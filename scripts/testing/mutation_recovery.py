"""Recover verified workers only from earlier attempts of this GitHub Actions run."""

from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import hashlib
import io
import os
import re
import subprocess
import zlib
from zipfile import BadZipFile, ZipFile

from mutation_history import Actions, DIGEST, NUMBER, valid
from mutation_impact import digest

MAX_BYTES = 16 * 1024 * 1024
ERRORS = (OSError, ValueError, KeyError, TypeError, AttributeError, RuntimeError,
          OverflowError, subprocess.SubprocessError, BadZipFile, zlib.error)


def execution_digest(plan):
    """Bind the entire execution, excluding retry bookkeeping and display metadata."""
    identity = {key: value for key, value in plan.items()
                if key not in {'planning_seconds', 'latest_full', 'recovery'}}
    identity['context'] = {key: value for key, value in plan['context'].items() if key != 'attempt'}
    return digest(identity)


def logged_checksum(api, job, kind, plan_hash):
    log = api.get(f"jobs/{job['id']}/logs", binary=True).decode(errors='replace')
    marker = f'EXPEDFLOW_{kind}_SHA256 '
    match = re.search(marker + r'([a-f0-9]{64}) ([a-f0-9]{64})[ \t\r]*$', log, re.M)
    if log.count(marker) != 1 or not match or match[1] != plan_hash:
        raise ValueError(f'Missing or incompatible {kind} receipt.')
    return match[2]


def successful(job, run, attempt, head):
    return (job['run_id'] == run and job['run_attempt'] == attempt and job['head_sha'] == head
            and job['status'] == 'completed' and job['conclusion'] == 'success'
            and type(job['id']) is int and job['id'] > 0)


def read_worker(api, job, shard, plan_hash, plan_checksum):
    from mutation import decode

    run, attempt = job['run_id'], job['run_attempt']
    name = f'mutation-shard-{shard}-attempt-{attempt}'
    response = api.get(f'runs/{run}/artifacts', f'name={name}')
    if response['total_count'] != 1 or len(response['artifacts']) != 1:
        raise ValueError('Missing or ambiguous shard archive.')
    artifact = response['artifacts'][0]
    source = artifact['workflow_run']
    if (artifact['name'] != name or artifact['expired'] is not False
            or source['id'] != run or source['head_sha'] != job['head_sha']
            or source['repository_id'] != source['head_repository_id']
            or str(source['repository_id']) != os.environ['GITHUB_REPOSITORY_ID']
            or type(artifact['id']) is not int or artifact['id'] <= 0
            or not 0 < artifact['size_in_bytes'] <= MAX_BYTES):
        raise ValueError('Invalid shard archive origin.')
    blob = api.get(f"artifacts/{artifact['id']}/zip", binary=True)
    checksum = hashlib.sha256(blob).hexdigest()
    if len(blob) != artifact['size_in_bytes'] or artifact['digest'] != f'sha256:{checksum}':
        raise ValueError('Shard archive integrity check failed.')
    with ZipFile(io.BytesIO(blob)) as archive:
        members = [item for item in archive.infolist() if item.filename.split('/')[-1] == 'report.json']
        if (len(members) != 1 or members[0].filename != 'mutation-shard/report.json'
                or not 0 < members[0].file_size <= MAX_BYTES):
            raise ValueError('Invalid shard report layout.')
        report = decode(archive.read(members[0]))
    # A run-scoped artifact name alone does not identify its producing job.
    report_checksum = logged_checksum(api, job, 'SHARD', plan_hash)
    if report['context']['attempt'] != str(attempt):
        raise ValueError('Worker attempt does not match the producing job.')
    return {'report': report, 'job': job['id'], 'artifact': artifact['id'], 'plan_sha256': plan_checksum,
            'archive_sha256': checksum, 'report_sha256': report_checksum, 'execution_sha256': plan_hash}


def verify_worker(proof, plan, inventory, shard, plan_hash):
    from mutation import reconcile_shard

    report = proof['report']
    attempt = report['context']['attempt']
    if (not valid(attempt, NUMBER) or int(attempt) >= int(plan['context']['attempt'])
            or not valid(proof['plan_sha256'], DIGEST) or proof['execution_sha256'] != plan_hash
            or not valid(proof['archive_sha256'], DIGEST) or proof['report_sha256'] != digest(report)
            or any(type(proof[key]) is not int or proof[key] <= 0 for key in ('job', 'artifact'))):
        raise ValueError('Invalid recovered worker provenance.')
    original = plan | {'context': plan['context'] | {'attempt': attempt}}
    reconcile_shard(report, original, inventory, proof['plan_sha256'], shard)


def recover(plan, inventory):
    """Prefer the latest actual execution of each shard. Missing proof means fresh work."""
    current = plan['context']
    if (not valid(current['attempt'], NUMBER) or current['attempt'] == '1' or not plan['shards']
            or not os.environ.get('GH_TOKEN') or not os.environ.get('GITHUB_REPOSITORY')
            or (os.environ.get('GITHUB_EVENT_NAME') == 'pull_request'
                and not os.environ.get('MUTATION_TRUSTED_BRANCH'))):
        return {}
    api = Actions(os.environ['GITHUB_REPOSITORY'])
    run, head = int(current['run']), plan['lineage']['head']
    plan_hash = execution_digest(plan)
    remaining = set(plan['shards'])
    candidates = {}
    for attempt in range(int(current['attempt']) - 1, 0, -1):
        if not remaining:
            break
        try:
            page = api.get(f'runs/{run}/attempts/{attempt}/jobs', 'per_page=100')
            jobs = page['jobs']
            if page['total_count'] != len(jobs):
                break
            planners = [j for j in jobs if j['name'] == 'mutation-plan']
            if len(planners) != 1 or not successful(planners[0], run, attempt, head):
                break
            checksum = logged_checksum(api, planners[0], 'PLAN', plan_hash)
            for key in sorted(remaining):
                matches = [j for j in jobs if j['name'] == f'mutation-shards ({key})']
                if matches:
                    remaining.remove(key)
                    if len(matches) == 1 and successful(matches[0], run, attempt, head):
                        candidates[key] = matches[0], checksum
        except ERRORS:
            print(f'Cannot verify jobs in attempt {attempt}. Scheduling unverified shards.')
            break

    def load(key):
        try:
            job, checksum = candidates[key]
            proof = read_worker(api, job, key, plan_hash, checksum)
            verify_worker(proof, plan, inventory, int(key), plan_hash)
            return key, proof
        except ERRORS:
            print(f'Shard {key} has no compatible verified result. Scheduling fresh work.')
            return key, None

    with ThreadPoolExecutor(4) as pool:
        verified = {key: proof for key, proof in pool.map(load, candidates) if proof is not None}

    # Conflicting sources or native IDs invalidate both sides of the conflict.
    def identifiers(proof):
        yield 'job', proof['job']
        yield 'artifact', proof['artifact']
        for row in proof['report']['outcomes']:
            yield 'native', row['native_id']

    counts = Counter(item for proof in verified.values() for item in identifiers(proof))
    return {key: proof for key, proof in verified.items() if all(counts[item] == 1 for item in identifiers(proof))}
