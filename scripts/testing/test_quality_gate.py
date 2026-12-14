"""Reproduce the retained job projections seen during the Q.1 E2E retry."""

import copy
import hashlib
import io
import json
import os
import unittest
from unittest.mock import patch
from zipfile import ZipFile

from mutation import configuration, gate_record, impact_fingerprint
from mutation_history import Actions
from mutation_impact import digest
from mutation_recovery import source_job
from quality_gate import CORE, EXTENDED, MUTATION, Rejected, evaluate

RUN = 49233911960
HEAD = '0bf33118b31e77dac069053f8e62453c08d2d5d6'
TREE = '59cc237b02cd00c7e54b09118ac136f27b1e736e'


def job(name, attempt, producer, index):
    # GitHub assigns a new ID and creation time even to jobs that never ran again.
    return {'name': name, 'id': attempt * 100 + index, 'run_id': RUN, 'run_attempt': attempt,
            'head_sha': HEAD, 'status': 'completed', 'conclusion': 'success', 'labels': ['ubuntu-24.04'],
            'runner_id': producer * 1000 + index, 'created_at': f'2026-12-14T0{attempt}:00:00Z',
            'started_at': f'2026-12-14T0{producer}:01:00Z', 'completed_at': f'2026-12-14T0{producer}:10:00Z'}


class RetryGateTest(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, GITHUB_REPOSITORY='owner/repository', MUTATION_REF_HEAD=HEAD))
        self.config = configuration()
        self.needs = {name: {'result': 'success'} for name in CORE + EXTENDED + MUTATION}
        self.needs['backend-tests']['outputs'] = {'mutation_policy': 'enabled', 'database': 'passed',
                                                   'contract': 'passed'}
        self.static = {'mode': 'fresh', 'run': str(RUN), 'attempt': '1', 'candidate': {'commit': HEAD, 'tree': TREE},
                       'check': 'backend-quality', 'runtime': 'a' * 64}
        self.plan = {'mode': 'full', 'attempt': '1', 'work': 'yes', 'total': '4876', 'recovered': '0',
                     'plan_sha256': 'b' * 64, 'execution_sha256': 'c' * 64}
        self.needs['mutation-plan']['outputs'] = self.plan
        self.history = {
            'schema': 2, 'passed': True, 'mode': 'full', 'context': {'commit': HEAD, 'configuration': self.config,
                                                                    'run': str(RUN), 'attempt': '1'},
            'lineage': {'tree': TREE, 'head': HEAD, 'base': ''}, 'plan_attempt': '1',
            'snapshot': {'files': {'routes/api.php': 'blob'}, 'environment': 'd' * 64},
            'execution_sha256': self.plan['execution_sha256'], 'plan_sha256': self.plan['plan_sha256'],
            'total': 4876, 'evaluated': 4876, 'reused': 0, 'detected': 4265, 'fresh_counts': {'tested': 4265},
            'workers': {str(i): {} for i in range(1, 17)}, 'recovery': {}, 'retained_workers': 0,
            'score': 4265 * 100 / 4876,
        }
        self.logs = {}
        self.jobs = {}
        for attempt in (1, 2, 3):
            self.jobs[attempt] = [job(name, attempt, 1, i) for i, name in
                                  enumerate(('backend-quality', 'mutation-plan', 'mutation'))]
            e2e = job('e2e', attempt, min(attempt, 2), 3)
            if attempt == 1:
                e2e['conclusion'] = 'failure'
            self.jobs[attempt].append(e2e)
        self.publish()

    def publish(self):
        self.record = gate_record(self.history)
        self.logs[100] = f"EXPEDFLOW_STATIC_SHA256 {self.config} {digest(self.static)}"
        self.logs[101] = f"EXPEDFLOW_PLAN_SHA256 {self.plan['execution_sha256']} {self.plan['plan_sha256']}"
        self.logs[102] = f"EXPEDFLOW_MUTATION_SHA256 {self.config} {digest(self.record)}"
        stream = io.BytesIO()
        with ZipFile(stream, 'w') as archive:
            archive.writestr('mutation-history.json', json.dumps(self.history))
        self.blob = stream.getvalue()
        self.artifact = {'id': 42, 'expired': False, 'name': 'mutation-history-v2', 'workflow_run': {'id': RUN},
                         'size_in_bytes': len(self.blob), 'digest': 'sha256:' + hashlib.sha256(self.blob).hexdigest()}

    def request(self, path, *_args, **_kwargs):
        if path.startswith(f'runs/{RUN}/attempts/'):
            jobs = self.jobs[int(path.split('/')[3])]
            return {'jobs': jobs, 'total_count': len(jobs)}
        if path.startswith('jobs/'):
            return self.logs[int(path.split('/')[1])].encode()
        if path == f'runs/{RUN}/artifacts':
            return {'artifacts': [self.artifact]}
        if path == 'artifacts/42/zip':
            return self.blob
        self.fail('Unauthorized Actions request')

    def validate(self, attempt='3'):
        self.needs['backend-quality']['outputs'] = {'record': json.dumps(self.static)}
        self.needs['mutation']['outputs'] = {'record': json.dumps(self.record)}
        with patch.object(Actions, 'get', side_effect=self.request), patch('quality_gate.verify_checkout') as checkout, \
                patch('mutation.ancestor', return_value=True):
            evaluate(self.needs, 'workflow_dispatch', HEAD, TREE, 'success', 'full', 16, 'enabled', str(RUN), attempt)
            if attempt != '1':
                checkout.assert_called_once()

    def test_incident_49233911960_and_individual_e2e_retry_retain_original_attempts(self):
        row = {'file': 'routes/api.php', 'source': 'blob', 'mutated_sha256': 'e' * 64, 'start': 1, 'end': 1,
               'mutator': 'Pest\\Mutate\\Mutators\\Removal', 'seconds': 1, 'infrastructure_failure': None,
               'impact': impact_fingerprint(self.history['snapshot'], 'routes/api.php'),
               'origin': {'kind': 'fresh', 'run': str(RUN), 'attempt': '1', 'head': HEAD, 'commit': HEAD,
                          'base': '', 'executed_at': '2026-12-14T01:09:00Z'}}
        self.history['results'] = [row | {'id': f'{i:064x}', 'native_id': f'{i:016x}',
                                         'result': 'tested' if i < 4265 else 'untested'} for i in range(4876)]
        self.publish()
        with patch.object(Actions, 'get', side_effect=self.request):
            self.assertEqual(source_job(Actions('owner/repository'), RUN, 3, HEAD, 'e2e')['run_attempt'], 2)
        original = copy.deepcopy((self.record, self.static, self.plan))
        self.validate('2')
        self.validate('3')
        self.assertEqual(original, (self.record, self.static, self.plan))
        self.needs['e2e']['result'] = 'failure'
        with self.assertRaisesRegex(Rejected, 'e2e must be success'):
            self.validate()

    def test_mixed_attempts_one_two_and_three(self):
        self.static['attempt'] = '2'
        self.jobs[2][0] = job('backend-quality', 2, 2, 0)
        self.jobs[3][0] = job('backend-quality', 3, 2, 0)
        self.logs[200] = f"EXPEDFLOW_STATIC_SHA256 {self.config} {digest(self.static)}"
        self.jobs[3][2] = job('mutation', 3, 3, 2)
        self.record.update(attempt='3', retained_workers=15)
        with patch.object(Actions, 'get', side_effect=self.request):
            self.needs['backend-quality']['outputs'] = {'record': json.dumps(self.static)}
            self.needs['mutation']['outputs'] = {'record': json.dumps(self.record)}
            evaluate(self.needs, 'workflow_dispatch', HEAD, TREE, 'success', 'full', 16, 'enabled', str(RUN), '3')

    def test_rejects_relabelled_candidates_runs_and_attempts(self):
        for record in (self.static, self.record):
            for change in ({'candidate': {'commit': HEAD, 'tree': '0' * 40}},
                           {'candidate': {'commit': '0' * 40, 'tree': TREE}}, {'run': '77'},
                           *({'attempt': value} for value in ('0', '01', '-1', 1, True, '2', '3', '4', ''))):
                with self.subTest(change=change), patch.dict(record, change), self.assertRaises(Rejected):
                    self.validate()

    def test_failed_duplicate_stale_or_incomplete_sources_are_rejected(self):
        for change in ({'conclusion': 'failure'}, {'conclusion': 'cancelled'}, {'status': 'in_progress'},
                       {'head_sha': '0' * 40}, {'labels': ['other']}, {'run_id': 6}, {'runner_id': 8},
                       {'run_attempt': 2}, {'completed_at': None}):
            with patch.dict(self.jobs[1][0], change), self.assertRaisesRegex(Rejected, 'backend-quality'):
                self.validate()
        self.jobs[1].append(self.jobs[1][0])
        with self.assertRaises(Rejected):
            self.validate()
        self.jobs[1] = []
        with self.assertRaises(Rejected):
            self.validate()

    def test_manipulation_and_missing_receipts_are_rejected(self):
        for record, changes in ((self.static, {'runtime': '9' * 64}), (self.record, {'detected': 4266, 'fresh_detected': 4266}),
                                (self.plan, {'total': '4875'}), (self.plan, {'execution_sha256': 'f' * 64}),
                                (self.artifact, {'digest': 'sha256:' + '0' * 64}), (self.artifact, {'expired': True})):
            with patch.dict(record, changes), self.assertRaises(Rejected):
                self.validate()
        for key in list(self.logs):
            with patch.dict(self.logs, {key: 'sensitive-placeholder'}), self.assertRaises(Rejected) as caught:
                self.validate()
            self.assertNotIn('sensitive-placeholder', str(caught.exception))

    def test_receipt_alone_cannot_validate_incomplete_mutation_inventory(self):
        self.history['results'] = []
        self.publish()
        with self.assertRaisesRegex(Rejected, 'mutation inventory'):
            self.validate()
