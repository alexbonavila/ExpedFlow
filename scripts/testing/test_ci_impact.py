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

    def test_existing_policy_treats_browser_inputs_as_unattributed(self):
        source = 'app/Http/Controllers/Example.php'
        result = file_reasons(snapshot(), snapshot(BROWSER_PATHS), {source})
        self.assertEqual(result[source], 'shared-or-unattributed-input-changed')
