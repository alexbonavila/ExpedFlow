"""Static check evidence fixtures use synthetic identifiers and artifacts."""

import io
import json
import unittest
from unittest.mock import Mock, patch
from zipfile import ZipFile

from core_evidence import (
    ARTIFACT, CHECK, FILENAME, MAX_ARCHIVE, STEP, WORKFLOW, artifact, eligible_run,
    evidence, successful_jobs, tooling_test_count, validate,
)


REPO = 'owner/project'
HEAD = 'a' * 40
TREE = 'b' * 40
REFERENCE = {'commit': HEAD, 'tree': TREE}
RUN = {
    'id': 81, 'run_attempt': 2, 'workflow_id': 15, 'path': WORKFLOW, 'event': 'push',
    'head_branch': 'main', 'head_sha': HEAD, 'status': 'completed', 'conclusion': 'success',
    'repository': {'full_name': REPO}, 'head_repository': {'full_name': REPO},
}
INPUTS, RUNTIME = 'c' * 64, 'd' * 64


def sample():
    return evidence(REPO, REFERENCE, '81', '2', INPUTS, RUNTIME, 42)


def zip_payload(filename, body):
    output = io.BytesIO()
    with ZipFile(output, 'w') as archive:
        archive.writestr(filename, body)
    return output.getvalue()


class CoreEvidenceTest(unittest.TestCase):
    def test_only_successful_ancestral_protected_main_pushes_qualify(self):
        with patch('core_evidence.ancestor', return_value=True):
            self.assertTrue(eligible_run(RUN, 15, REPO, HEAD))
            for field, value in (
                ('head_repository', {'full_name': 'fork/project'}),
                ('repository', {'full_name': 'fork/project'}), ('event', 'pull_request'),
                ('head_branch', 'feat/unrelated'), ('status', 'in_progress'),
                ('conclusion', 'cancelled'), ('workflow_id', 17), ('path', 'other.yml'),
            ):
                with self.subTest(field=field):
                    self.assertFalse(eligible_run(RUN | {field: value}, 15, REPO, HEAD))
        with patch('core_evidence.ancestor', return_value=False):
            self.assertFalse(eligible_run(RUN, 15, REPO, HEAD))

    def test_jobs_are_unique_successful_and_identify_the_fresh_step_and_attempt(self):
        jobs = [
            {'name': name, 'status': 'completed', 'conclusion': 'success',
             'run_id': 81, 'run_attempt': 2, 'steps': [{'name': STEP, 'conclusion': 'success'}]}
            for name in (CHECK, 'quality-gate')
        ]
        self.assertTrue(successful_jobs(jobs, RUN))
        for changed in (
            jobs[:1], jobs + jobs[:1], [jobs[0] | {'run_attempt': 1}, jobs[1]],
            [jobs[0] | {'conclusion': 'failure'}, jobs[1]], [jobs[0] | {'steps': []}, jobs[1]],
        ):
            self.assertFalse(successful_jobs(changed, RUN))

    def test_legacy_wrong_tree_runtime_recipe_or_incomplete_reports_are_rejected(self):
        validate(sample(), REPO, REFERENCE, RUN, INPUTS, RUNTIME)
        for field, value in (
            ('reference', REFERENCE | {'tree': 'e' * 40}), ('inputs', 'e' * 64),
            ('runtime', 'e' * 64), ('attempt', '1'), ('run', '82'), ('schema', 0),
            ('mode', 'reused'), ('repository', 'fork/project'),
        ):
            with self.subTest(field=field), self.assertRaises(ValueError):
                validate(sample() | {field: value}, REPO, REFERENCE, RUN, INPUTS, RUNTIME)
        for report in ({'tooling_tests': 42}, sample()['report'] | {'tooling_tests': 0},
                       sample()['report'] | {'tooling_tests': True}):
            with self.subTest(report=report), self.assertRaises(ValueError):
                validate(sample() | {'report': report}, REPO, REFERENCE, RUN, INPUTS, RUNTIME)

    def test_attempt_bound_archive_requires_exact_metadata_size_and_member(self):
        report = zip_payload(FILENAME, json.dumps(sample()))
        item = {
            'id': 75, 'name': ARTIFACT + '2', 'expired': False, 'size_in_bytes': len(report),
            'workflow_run': {'id': 81, 'head_sha': HEAD, 'head_branch': 'main'},
        }
        api = Mock()
        api.get.side_effect = [{'artifacts': [item]}, report]
        self.assertEqual(artifact(api, RUN), (sample(), '75'))

        for items in ([], [item, item], [item | {'expired': True}],
                      [item | {'name': ARTIFACT + '1'}], [item | {'size_in_bytes': MAX_ARCHIVE + 1}],
                      [item | {'workflow_run': item['workflow_run'] | {'head_sha': 'e' * 40}}]):
            api.get.side_effect = [{'artifacts': items}]
            with self.subTest(items=items), self.assertRaises(ValueError):
                artifact(api, RUN)
        for content in (zip_payload('../' + FILENAME, json.dumps(sample())),
                        zip_payload(FILENAME, '{"schema":1,"schema":1}'), b'x' * (MAX_ARCHIVE + 1)):
            api.get.side_effect = [{'artifacts': [item]}, content]
            with self.assertRaises(ValueError):
                artifact(api, RUN)

    def test_tooling_test_counts_require_successful_runner_output(self):
        self.assertEqual(tooling_test_count('Ran 42 tests in 0.9s\n\nOK\n'), 42)
        for log in ('Ran 0 tests in 0.0s\nOK\n', 'Ran 10 tests in 0.2s\nFAILED\n', 'OK\n'):
            with self.subTest(log=log), self.assertRaises(ValueError):
                tooling_test_count(log)


class DiscoveryTest(unittest.TestCase):
    def test_warm_frontend_lookup_reports_reference_and_artifact_bound_to_candidate(self):
        import os
        from core_evidence import reuse, inputs

        files = {'app/Ping.php': '100644:' + '4' * 40}
        new = files | {'resources/js/spa/App.vue': '100644:' + '5' * 40}
        candidate = 'f' * 40
        source = evidence(REPO, REFERENCE, '81', '2', inputs(files), RUNTIME, 42)
        api = Mock()

        def github(path, *_args, **_kwargs):
            return {
                'branches/main': {'protected': True, 'commit': {'sha': HEAD}},
                'workflows/phase-b.yml': {'id': 15},
                'workflows/phase-b.yml/runs': {'workflow_runs': [RUN]},
                'runs/81/attempts/2/jobs': {'jobs': [
                    {'name': name, 'status': 'completed', 'conclusion': 'success',
                     'run_id': 81, 'run_attempt': 2, 'steps': [{'name': STEP, 'conclusion': 'success'}]}
                    for name in (CHECK, 'quality-gate')
                ]},
            }[path]

        api.get.side_effect = github
        with (patch.dict(os.environ, GITHUB_REPOSITORY=REPO),
              patch('core_evidence.Actions', return_value=api),
              patch('core_evidence.trusted_candidate', return_value=HEAD),
              patch('core_evidence.ancestor', return_value=True),
              patch('core_evidence.tree_id', side_effect=lambda value: TREE if value == HEAD else 'e' * 40),
              patch('core_evidence.tree_files', side_effect=lambda value: files if value == HEAD else new),
              patch('core_evidence.runtime', return_value=RUNTIME),
              patch('core_evidence.artifact', return_value=(source, '75')) as archive):
            decision = reuse(candidate)
            self.assertEqual(decision['candidate'], {'commit': candidate, 'tree': 'e' * 40})
            self.assertEqual(decision['mode'], 'reused')
            self.assertEqual(decision['provenance'], {
                'run': '81', 'attempt': '2', 'artifact': '75', 'reference': REFERENCE,
            })
            archive.return_value = (source | {'runtime': 'f' * 64}, '75')
            with self.assertRaisesRegex(ValueError, 'No compatible'):
                reuse(candidate)

    def test_exact_pr_parents_and_repository_are_required(self):
        import os
        from pathlib import Path
        from tempfile import TemporaryDirectory
        from core_evidence import trusted_candidate

        head, candidate = 'e' * 40, 'f' * 40
        pull = {'base': {'ref': 'main', 'sha': HEAD, 'repo': {'full_name': REPO}},
                'head': {'sha': head, 'repo': {'full_name': REPO}}}
        with TemporaryDirectory() as directory:
            event_path = Path(directory) / 'event.json'
            with (patch.dict(os.environ, GITHUB_EVENT_NAME='pull_request',
                             GITHUB_SHA=candidate, GITHUB_EVENT_PATH=str(event_path)),
                  patch('core_evidence.git') as git):
                event_path.write_text(json.dumps({'pull_request': pull}))
                git.side_effect = [HEAD.encode(), f'{candidate} {HEAD} {head}'.encode()]
                self.assertEqual(trusted_candidate(REPO, candidate), HEAD)
                git.side_effect = [HEAD.encode(), f'{candidate} {head} {HEAD}'.encode()]
                with self.assertRaisesRegex(ValueError, 'exact PR integration'):
                    trusted_candidate(REPO, candidate)
                event_path.write_text(json.dumps({'pull_request':
                    pull | {'head': pull['head'] | {'repo': {'full_name': 'fork/project'}}}
                }))
                with self.assertRaisesRegex(ValueError, 'fork'):
                    trusted_candidate(REPO, candidate)
