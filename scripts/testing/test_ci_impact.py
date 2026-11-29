"""Dependency and trust regressions for the hosted check policy."""

import unittest

from mutation_impact import file_reasons


L09_PATHS = (
    'routes/web.php', 'resources/views/app.blade.php',
    'tests/Feature/SecurityHeadersTest.php', 'tests/Support/spa-browser-fixture.php',
    'resources/js/spa/AppShell.vue', 'e2e/spa-accessibility.spec.ts',
)
BROWSER_PATHS = (
    'resources/js/spa/AppShell.vue', 'resources/js/spa/theme.css',
    'frontend-tests/AppShell.test.ts', 'e2e/spa-accessibility.spec.ts',
)


def snapshot(paths=()):
    source = 'app/Http/Controllers/Example.php'
    test = 'tests/Feature/ExampleTest.php'
    return {
        'files': {source: '100644:' + 'a' * 40, test: '100644:' + 'b' * 40,
                  **dict.fromkeys(paths, '100644:' + 'c' * 40)},
        'environment': 'd' * 64,
        'coverage': {'tests': [test], 'files': {source: {test: 'e' * 64}}},
    }


class BaselineImpactTest(unittest.TestCase):
    def test_phase_l_integration_inputs_require_fresh_mutation_evidence(self):
        source = 'app/Http/Controllers/Example.php'
        result = file_reasons(snapshot(), snapshot(L09_PATHS), {source})
        self.assertEqual(result[source], 'shared-or-unattributed-input-changed')

    def test_browser_inputs_keep_verified_php_coverage_reusable(self):
        source = 'app/Http/Controllers/Example.php'
        result = file_reasons(snapshot(), snapshot(BROWSER_PATHS), {source})
        self.assertEqual(result[source], 'verified-equivalent')


class ClassifierTest(unittest.TestCase):
    def setUp(self):
        from check_impact import classify

        self.classify = classify
        self.files = snapshot()['files']
        self.entry = '100644:' + 'f' * 40

    def test_audited_additions_and_deletions_with_regular_modes_are_browser_only(self):
        new = self.files | dict.fromkeys(BROWSER_PATHS, self.entry)
        for before, after in ((self.files, new), (new, self.files)):
            with self.subTest(after=after):
                scope, changed = self.classify(before, after)
                self.assertEqual(scope, 'frontend-only')
                self.assertEqual([row['path'] for row in changed], sorted(BROWSER_PATHS))
        self.assertEqual(self.classify(self.files, new), self.classify(
            dict(reversed(list(self.files.items()))), dict(reversed(list(new.items())))
        ))

    def test_shared_unknown_and_machine_read_paths_require_fresh_checks(self):
        for path in (
            'resources/views/app.blade.php', 'routes/web.php', 'docs/openapi/v1.json',
            'docs/unknown.md', 'scripts/testing/serve.sh', '.github/actions/php/action.yml',
            '.github/workflows/phase-b.yml', 'package-lock.json', 'vite.config.js',
            'resources/js/spa/adapter.d.ts', 'resources/js/spa/build.config.ts',
            'Resources/js/spa/App.vue', 'e2e/setup.ts', 'tests/Fixtures/input.json',
        ):
            with self.subTest(path=path):
                result, _ = self.classify(self.files, self.files | {
                    BROWSER_PATHS[0]: self.entry, path: self.entry,
                })
                self.assertEqual(result, 'mixed-or-unknown')

    def test_modes_and_renames_across_boundaries_are_conservative(self):
        old = self.files | {BROWSER_PATHS[0]: self.entry}
        for mode in ('100755', '120000', '160000'):
            with self.subTest(mode=mode):
                changed = old | {BROWSER_PATHS[0]: self.entry.replace('100644', mode)}
                self.assertEqual(self.classify(old, changed)[0], 'mixed-or-unknown')
        for destination in ('docs/CI.md', 'resources/views/app.blade.php', 'unknown.vue'):
            with self.subTest(destination=destination):
                self.assertEqual(self.classify(old, self.files | {destination: self.entry})[0],
                                 'mixed-or-unknown')

    def test_missing_malformed_and_nondeterministic_inputs_fail_closed(self):
        for mapping in ({}, None, self.files | {'a/../b': self.entry},
                        self.files | {'a//b': self.entry}, self.files | {'path': 'unknown'}):
            with self.subTest(mapping=mapping):
                self.assertEqual(self.classify(mapping, self.files), ('unavailable', []))
        from check_impact import decision_report

        report = decision_report({'commit': 'a' * 40, 'tree': 'b' * 40},
                                 {'commit': 'c' * 40, 'tree': 'd' * 40},
                                 self.files, self.files | {BROWSER_PATHS[0]: self.entry})
        self.assertEqual(report['checks']['backend-quality'], 'proof-required')
        self.assertEqual(report['changed_count'], 1)


class MutationInputTest(unittest.TestCase):
    def test_browser_edits_require_both_coverage_maps(self):
        source = 'app/Http/Controllers/Example.php'
        current = snapshot(BROWSER_PATHS)
        for previous in (snapshot() | {'coverage': None},
                         snapshot() | {'coverage': {'tests': [], 'files': {}}}):
            self.assertEqual(file_reasons(previous, current, {source})[source], 'impact-coverage-unavailable')

    def test_contract_route_and_execution_recipe_changes_are_semantic(self):
        source = 'app/Http/Controllers/Example.php'
        for path in ('docs/openapi/v1.json', 'routes/web.php', '.github/workflows/phase-b.yml',
                     'scripts/testing/mutation.py'):
            with self.subTest(path=path):
                self.assertEqual(file_reasons(snapshot(), snapshot((path,)), {source})[source],
                                 'shared-or-unattributed-input-changed')

    def test_workflow_budgets_and_pinned_upload_retention_are_metadata(self):
        from mutation_impact import semantic_workflow

        base = ('jobs:\n  backend-tests:\n    runs-on: ubuntu-24.04\n    timeout-minutes: 15\n'
                '    steps:\n      - uses: actions/upload-artifact@' + 'a' * 40 + '\n'
                '        with:\n          retention-days: 7\n      - run: composer test:coverage\n')
        self.assertEqual(semantic_workflow(base), semantic_workflow(
            base.replace('minutes: 15', 'minutes: 20').replace('days: 7', 'days: 8')
        ))
        self.assertNotEqual(semantic_workflow(base), semantic_workflow(base.replace('composer test', 'composer different')))
