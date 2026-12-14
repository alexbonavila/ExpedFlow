"""Publish and verify protected-main evidence for the static PHP quality check."""

import argparse
import io
import json
import os
from pathlib import Path
import platform
import re
import subprocess
import sys
from zipfile import BadZipFile, ZipFile

from check_impact import classify, decision_report, is_object_id, path_kind
from mutation import configuration, decode
from mutation_history import Actions, NUMBER, WORKFLOW, ancestor
from mutation_impact import digest, git, tree_files, tree_id


CHECK = 'backend-quality'
STEP = 'Run backend quality checks'
ARTIFACT = 'php-static-evidence-v1-attempt-'
FILENAME = 'php-static-evidence.json'
MAX_ARCHIVE = 1024 * 1024
CHECKS = ['tooling-tests', 'composer-validate', 'pint', 'larastan']
ERRORS = (OSError, ValueError, KeyError, TypeError, AttributeError, RuntimeError,
          subprocess.SubprocessError, BadZipFile)


def number(value):
    return isinstance(value, str) and NUMBER.fullmatch(value) is not None


def inputs(files):
    return digest({path: entry for path, entry in files.items()
                   if path_kind(path, entry, entry) not in {'browser-source', 'browser-test', 'prose'}})


def runtime():
    image_os, image_version = os.environ.get('ImageOS'), os.environ.get('ImageVersion')
    if not image_os or not image_version or os.environ.get('RUNNER_ENVIRONMENT') != 'github-hosted':
        raise ValueError('The effective hosted image could not be identified.')
    php = subprocess.check_output([
        'php', '-r', 'foreach (get_loaded_extensions() as $e) { $v[$e] = phpversion($e); } '
        'ksort($v); echo json_encode([PHP_VERSION, $v, ini_get("memory_limit"), ini_get("date.timezone")]);',
    ], timeout=10)
    return digest({
        'host': [image_os, image_version, platform.machine(), platform.release()],
        'python': platform.python_version(),
        'php': decode(php),
        'composer': subprocess.check_output(['composer', '--version', '--no-ansi'], timeout=10).decode().strip(),
        'git': git('--version').decode().strip(),
    })


def identity(commit):
    if not is_object_id(commit):
        raise ValueError('Invalid candidate commit.')
    return {'commit': commit, 'tree': tree_id(commit)}


def artifact(api, run):
    run_id, attempt = run['id'], run['run_attempt']
    name = ARTIFACT + str(attempt)
    matches = [value for value in api.get(f'runs/{run_id}/artifacts', f'name={name}')['artifacts']
               if value.get('name') == name]
    if len(matches) != 1:
        raise ValueError('Static evidence artifact is missing or ambiguous.')
    found = matches[0]
    origin = found['workflow_run']
    if (found['expired'] is not False or not number(str(found['id']))
            or not 0 < found['size_in_bytes'] <= MAX_ARCHIVE
            or origin['id'] != run_id or origin['head_sha'] != run['head_sha']
            or origin['head_branch'] != 'main'):
        raise ValueError('Static evidence artifact metadata does not match.')
    blob = api.get(f"artifacts/{found['id']}/zip", binary=True)
    if len(blob) > MAX_ARCHIVE:
        raise ValueError('Static evidence archive exceeds its limit.')
    with ZipFile(io.BytesIO(blob)) as archive:
        files = archive.infolist()
        if (len(files) != 1 or files[0].filename != FILENAME
                or not 0 < files[0].file_size <= MAX_ARCHIVE or files[0].flag_bits & 1):
            raise ValueError('Static evidence archive member is invalid.')
        return decode(archive.read(files[0])), str(found['id'])


def eligible_run(run, workflow_id, repository, base):
    return (run.get('workflow_id') == workflow_id and run.get('path') == WORKFLOW
            and run.get('event') == 'push' and run.get('head_branch') == 'main'
            and run.get('status') == 'completed' and run.get('conclusion') == 'success'
            and (run.get('repository') or {}).get('full_name') == repository
            and (run.get('head_repository') or {}).get('full_name') == repository
            and number(str(run.get('id'))) and number(str(run.get('run_attempt')))
            and ancestor(run.get('head_sha'), base))


def successful_jobs(jobs, run):
    for name in (CHECK, 'quality-gate'):
        matches = [job for job in jobs if job.get('name') == name]
        if len(matches) != 1:
            return False
        job = matches[0]
        if (job.get('status') != 'completed' or job.get('conclusion') != 'success'
                or job.get('run_id') != run['id'] or job.get('run_attempt') != run['run_attempt']):
            return False
        if name == CHECK:
            steps = [step for step in job.get('steps', []) if step.get('name') == STEP]
            if len(steps) != 1 or steps[0].get('conclusion') != 'success':
                return False
    return True


def evidence(repository, reference, run, attempt, input_digest, runtime_digest, tests):
    return {
        'schema': 1, 'repository': repository, 'workflow': WORKFLOW, 'event': 'push',
        'check': CHECK, 'mode': 'fresh', 'reference': reference, 'run': run, 'attempt': attempt,
        'inputs': input_digest, 'runtime': runtime_digest,
        'report': {'tooling_tests': tests, 'checks': CHECKS, 'result': 'passed'},
    }


def validate(payload, repository, reference, run, input_digest, runtime_digest):
    tests = payload['report']['tooling_tests']
    expected = evidence(repository, reference, str(run['id']), str(run['run_attempt']),
                        input_digest, runtime_digest, tests)
    if (type(payload['schema']) is not int or type(tests) is not int or not 0 < tests < 100_000
            or payload != expected):
        raise ValueError('Static check report or provenance does not match.')


def trusted_candidate(repository, commit):
    if os.environ.get('GITHUB_EVENT_NAME') != 'pull_request' or os.environ.get('GITHUB_SHA') != commit:
        raise ValueError('This event requires fresh static checks.')
    event = decode(Path(os.environ['GITHUB_EVENT_PATH']).read_bytes())
    pull = event['pull_request']
    base, head = pull['base'], pull['head']
    if (base['ref'] != 'main' or base['repo']['full_name'] != repository
            or head['repo']['full_name'] != repository
            or not is_object_id(base['sha']) or not is_object_id(head['sha'])
            or git('rev-parse', 'HEAD').decode().strip() != base['sha']):
        raise ValueError('The verifier is outside the protected base or the PR is from a fork.')
    parents = git('rev-list', '--parents', '-n', '1', commit).decode().split()
    if parents != [commit, base['sha'], head['sha']]:
        raise ValueError('The checkout is not the exact PR integration commit.')
    return base['sha']


def reuse(commit):
    candidate = identity(commit)
    repository = os.environ['GITHUB_REPOSITORY']
    base = trusted_candidate(repository, commit)
    base_files, files = tree_files(base), tree_files(commit)
    if classify(base_files, files)[0] != 'frontend-only':
        raise ValueError('The PR changes static quality inputs.')
    api = Actions(repository)
    main = api.get('branches/main', repository_path=True)
    if main.get('protected') is not True or not ancestor(base, main['commit']['sha']):
        raise ValueError('The recorded PR base is outside protected main ancestry.')
    workflow_id = api.get('workflows/phase-b.yml')['id']
    runs = api.get('workflows/phase-b.yml/runs', 'event=push', 'branch=main', 'status=success', 'per_page=8')
    current_inputs, current_runtime = inputs(files), runtime()
    for run in runs['workflow_runs']:
        try:
            if not eligible_run(run, workflow_id, repository, base):
                continue
            reference = identity(run['head_sha'])
            old = tree_files(reference['commit'])
            decision = decision_report(reference, candidate, old, files)
            if decision['classification'] != 'frontend-only' or inputs(old) != current_inputs:
                continue
            jobs = api.get(f"runs/{run['id']}/attempts/{run['run_attempt']}/jobs", 'per_page=100')['jobs']
            if not successful_jobs(jobs, run):
                continue
            payload, artifact_id = artifact(api, run)
            validate(payload, repository, reference, run, current_inputs, current_runtime)
            return {
                'check': CHECK, 'mode': 'reused', 'candidate': candidate, 'decision': decision,
                'provenance': {'run': str(run['id']), 'attempt': str(run['run_attempt']),
                               'artifact': artifact_id, 'reference': reference},
            }
        except ERRORS:
            continue
    raise ValueError('No compatible protected-main static evidence was verified.')


def tooling_test_count(log):
    count = re.findall(r'^Ran (\d+) tests? in [\d.]+s$', log, flags=re.M)
    if len(count) != 1 or not 0 < int(count[0]) < 100_000 or not re.search(r'^OK$', log, re.M):
        raise ValueError('Missing successful tooling test report.')
    return int(count[0])


def fresh(commit, log_path, output):
    candidate = identity(commit)
    if git('rev-parse', 'HEAD').decode().strip() != commit:
        raise ValueError('Fresh report does not describe this checkout.')
    tests = tooling_test_count(log_path.read_text())
    if os.environ.get('GITHUB_EVENT_NAME') == 'push' and os.environ.get('GITHUB_REF') == 'refs/heads/main':
        if os.environ.get('GITHUB_REF_PROTECTED') == 'true':
            run, attempt = os.environ.get('GITHUB_RUN_ID'), os.environ.get('GITHUB_RUN_ATTEMPT')
            if number(run) and number(attempt):
                try:
                    payload = evidence(os.environ['GITHUB_REPOSITORY'], candidate, run, attempt,
                                       inputs(tree_files(commit)), runtime(), tests)
                    output.write_text(json.dumps(payload, sort_keys=True) + '\n')
                except ERRORS:
                    print('Static evidence could not be seeded from this runtime.')
    return {'check': CHECK, 'mode': 'fresh', 'candidate': candidate}


def emit(record):
    record = record | {'run': os.environ['GITHUB_RUN_ID'], 'attempt': os.environ['GITHUB_RUN_ATTEMPT'],
                       'runtime': runtime()}
    print(f'EXPEDFLOW_STATIC_SHA256 {configuration()} {digest(record)}')
    with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as stream:
        print('record=' + json.dumps(record, separators=(',', ':')), file=stream)
    if summary := os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(summary, 'a', encoding='utf-8') as stream:
            candidate = record['candidate']
            print(f"## PHP static quality\n\n{record['mode']} on {candidate['commit']} (tree {candidate['tree']}).",
                  file=stream)
            if source := record.get('provenance'):
                decision = record['decision']
                print(f"Classification: {decision['classification']} across {decision['changed_count']} changed paths. "
                      f"Verified protected-main run {source['run']}, attempt {source['attempt']}, "
                      f"artifact {source['artifact']}.\n", file=stream)
            elif is_object_id(base := os.environ.get('MUTATION_REF_BASE')):
                try:
                    scope, changes = classify(tree_files(base), tree_files(candidate['commit']))
                    print(f"PR base {base}. Classification: {scope} across {len(changes)} changed paths.",
                          file=stream)
                except ERRORS:
                    print('PR base input comparison was unavailable.', file=stream)
            print('PHP suites, database and API contract evidence, real CIFS, frontend, browser and security checks '
                  'run fresh under this policy.', file=stream)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(dest='mode', required=True)
    modes.add_parser('reuse').add_argument('commit')
    producer = modes.add_parser('fresh')
    producer.add_argument('commit')
    producer.add_argument('log', type=Path)
    producer.add_argument('output', type=Path)
    args = parser.parse_args()
    try:
        if args.mode == 'reuse':
            emit(reuse(args.commit))
        else:
            emit(fresh(args.commit, args.log, args.output))
            if args.output.is_file():
                with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as stream:
                    print('seed=yes', file=stream)
    except ERRORS:
        sys.exit('Static quality evidence is unavailable or inconsistent.')


if __name__ == '__main__':
    main()
