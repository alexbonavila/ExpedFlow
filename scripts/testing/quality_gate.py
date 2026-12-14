"""Validate GitHub's effective job results and authenticate retained producer outputs."""

import os
import sys

from mutation import configuration, decode, gate_record, history_index, verify_checkout
from mutation_history import Actions, DIGEST, HISTORY_ARTIFACT, NUMBER, SHA, valid
from mutation_impact import digest
from mutation_recovery import ERRORS, logged_checksum, source_job

CORE = ('backend-quality', 'backend-tests', 'database-tests', 'frontend-quality',
        'frontend-tests', 'api-contract', 'security', 'codeql', 'build', 'e2e',
        'accessibility', 'storage-integration')
EXTENDED = ('performance', 'dynamic-security')
MUTATION = ('mutation-plan', 'mutation-shards', 'mutation')


class Rejected(ValueError):
    """Only fixed, non-sensitive diagnostic messages may leave the gate."""


def check(condition, message):
    if not condition:
        raise Rejected(message)


def verify_static(record, event):
    check(record.get('check') == 'backend-quality' and valid(record.get('runtime'), DIGEST),
          'backend-quality runtime or check identity is missing')
    if record.get('mode') == 'fresh':
        check(set(record) == {'attempt', 'candidate', 'check', 'mode', 'run', 'runtime'},
              'unexpected fresh backend-quality fields')
        return
    check(event == 'pull_request' and record.get('mode') == 'reused', 'static reuse is ineligible')
    source, decision = record.get('provenance', {}), record.get('decision', {})
    reference = source.get('reference', {})
    check(all(valid(source.get(key), NUMBER) for key in ('run', 'attempt', 'artifact'))
          and source['run'] != record['run'] and all(valid(reference.get(k), SHA) for k in ('commit', 'tree')),
          'invalid protected-main provenance')
    check(decision.get('schema') == 1 and decision.get('candidate') == record['candidate']
          and decision.get('reference') == reference and decision.get('classification') == 'frontend-only'
          and decision.get('checks', {}).get('backend-quality') == 'proof-required',
          'incompatible static reuse decision')


def verify_scores(record, plan, mode, limit):
    check(plan.get('mode') == record.get('mode') == mode, 'wrong mutation mode')
    for key in ('plan_sha256', 'execution_sha256'):
        check(valid(plan.get(key), DIGEST) and record.get(key) == plan[key], f'mutation {key} mismatch')
    check(valid(record.get('history_sha256'), DIGEST), 'missing mutation history checksum')
    check(valid(plan.get('attempt'), NUMBER) and record.get('plan_attempt') == plan['attempt']
          and int(plan['attempt']) <= int(record['attempt']), 'invalid planner attempt')
    for field in ('total', 'fresh', 'reused', 'detected', 'fresh_detected', 'workers', 'recovered_workers', 'retained_workers'):
        check(type(record.get(field)) is int and record[field] >= 0, f'invalid mutation {field}')
    total, fresh, reused = record['total'], record['fresh'], record['reused']
    detected, fresh_detected = record['detected'], record['fresh_detected']
    workers, recovered = record['workers'], record['recovered_workers']
    check(total > 0 and str(total) == plan.get('total') and fresh + reused == total, 'incomplete mutation inventory')
    check(mode != 'full' or reused == 0, 'full mutation cannot reuse historical outcomes')
    check(fresh_detected <= fresh and 0 <= detected - fresh_detected <= reused, 'invalid detection counts')
    check(detected * 100 >= total * 80, 'global mutation score below 80%')
    check(fresh_detected * 100 >= fresh * 80, 'fresh mutation score below 80%')
    check(str(recovered) == plan.get('recovered') and (not recovered or int(plan['attempt']) > 1),
          'invalid recovered worker count')
    check(workers <= min(limit, fresh), 'mutation worker limit exceeded')
    retained = record['retained_workers']
    check(retained + recovered <= workers and (not retained or int(plan['attempt']) < int(record['attempt'])),
          'invalid retained worker count')
    work = plan.get('work')
    check((work == 'yes' and workers > recovered)
          or (work == 'recovered' and workers == recovered > 0)
          or (work == 'no' and mode == 'incremental' and workers == fresh == recovered == 0),
          'matrix work does not reconcile with worker counts')


def verify_retry(api, records, run, attempt, head):
    # Resolve the latest actual execution independently, including jobs claimed as current.
    for name, record in records.items():
        stage = 'source job identity or outcome'
        try:
            job = source_job(api, run, attempt, head, name)
            check(str(job['run_attempt']) == record['attempt'], f'{name} producer attempt mismatch')
            if job['run_attempt'] == attempt:
                continue
            check('ubuntu-24.04' in job['labels'], f'{name} unexpected source runner')
            stage = 'producer configuration or log receipt'
            if name == 'mutation-plan':
                checksum = logged_checksum(api, job, 'PLAN', record['execution_sha256'])
                check(checksum == record['plan_sha256'], 'retained plan checksum mismatch')
            else:
                kind = 'STATIC' if name == 'backend-quality' else 'MUTATION'
                checksum = logged_checksum(api, job, kind, configuration())
                check(checksum == digest(record), f'{name} retained record checksum mismatch')
            if name == 'mutation':
                stage = 'history archive integrity'
                history, _ = api.artifact(run, HISTORY_ARTIFACT)
                check(history['context'] == {'commit': record['candidate']['commit'], 'configuration': configuration(),
                                             'run': str(run), 'attempt': record['attempt']},
                      'retained mutation context mismatch')
                check(gate_record(history) == record, 'retained mutation artifact does not match the record')
                stage = 'candidate tree or execution environment'
                verify_checkout(history, history['context'])
                stage = 'mutation inventory or outcomes'
                history_index(history, record['candidate']['commit'])
        except Rejected:
            raise
        except ERRORS:
            raise Rejected(f'{name} {stage} could not be verified') from None


def evaluate(needs, event, commit, tree, extended, mode, limit, policy, run, attempt):
    check(valid(commit, SHA) and valid(tree, SHA), 'invalid candidate commit or tree')
    check(valid(run, NUMBER) and valid(attempt, NUMBER), 'invalid run or attempt')
    check(set(needs) == set(CORE + EXTENDED + MUTATION), 'unexpected or missing prerequisite jobs')

    def require_job(name, expected='success'):
        check(needs[name].get('result') == expected, f'{name} must be {expected}')
        return needs[name].get('outputs', {})

    def record(name):
        try:
            value = decode(require_job(name)['record'])
        except (KeyError, TypeError, ValueError):
            raise Rejected(f'{name} missing or invalid record') from None
        check(value.get('candidate') == {'commit': commit, 'tree': tree}, f'{name} candidate mismatch')
        check(value.get('run') == run, f'{name} run mismatch')
        check(valid(value.get('attempt'), NUMBER) and int(value['attempt']) <= int(attempt),
              f'{name} invalid or future attempt')
        return value

    for job in CORE:
        require_job(job)
    for job in EXTENDED:
        require_job(job, extended)
    backend = require_job('backend-tests')
    check(backend.get('mutation_policy') == policy, 'backend mutation policy mismatch')
    for suite in ('database', 'contract'):
        check(backend.get(suite) == 'passed', f'{suite} suite evidence missing')
    records = {'backend-quality': record('backend-quality')}
    verify_static(records['backend-quality'], event)
    if mode == 'skipped':
        for job in MUTATION:
            require_job(job, 'skipped')
    else:
        plan = require_job('mutation-plan')
        require_job('mutation-shards', 'success' if plan.get('work') == 'yes' else 'skipped')
        records['mutation-plan'] = plan
        records['mutation'] = record('mutation')
        verify_scores(records['mutation'], plan, mode, limit)
    if int(attempt) > 1:
        verify_retry(Actions(os.environ['GITHUB_REPOSITORY']), records, int(run), int(attempt),
                     os.environ.get('MUTATION_REF_HEAD') or commit)


if __name__ == '__main__':
    try:
        event, commit, tree, extended, mode, limit = sys.argv[1:]
        evaluate(decode(os.environ['NEEDS_RESULTS']), event, commit, tree, extended, mode, int(limit),
                 os.environ['EXPEDFLOW_MUTATION_POLICY'], os.environ['GITHUB_RUN_ID'], os.environ['GITHUB_RUN_ATTEMPT'])
    except Rejected as error:
        sys.exit(f'Quality gate rejected: {error}.')
    except ERRORS:
        sys.exit('Quality gate rejected malformed or missing job evidence.')
    print('All required job results and evidence verified.')
