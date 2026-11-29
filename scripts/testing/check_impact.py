"""Classify immutable Git inputs independently of evidence eligibility."""

import re


OBJECT_ID = re.compile(r'[0-9a-f]{40}')
ENTRY = re.compile(r'(100644|100755|120000|160000):([0-9a-f]{40})')
PART = r'[A-Za-z0-9][A-Za-z0-9_.-]*'
SPA = re.compile(rf'resources/js/spa/(?:{PART}/)*{PART}\.(?:vue|ts|css)')
BROWSER_TEST = re.compile(rf'(?:frontend-tests/{PART}\.test\.ts|e2e/{PART}\.spec\.ts)')
PROSE = frozenset({
    'AGENTS.md', 'README.md', 'CONTRIBUTING.md', 'LICENSE',
    'docs/API.md', 'docs/API_K_BASELINE.md', 'docs/API_V1_COVERAGE.md',
    'docs/ARCHITECTURE.md', 'docs/CI.md', 'docs/CODING_STANDARDS.md',
    'docs/DATABASE.md', 'docs/DEVELOPMENT_PLAN.md', 'docs/REQUIREMENTS.md',
    'docs/SECURITY.md', 'docs/TESTING.md',
})
BACKEND = ('app/', 'bootstrap/', 'config/', 'database/', 'lang/', 'routes/', 'tests/')
SHARED = ('.github/', 'resources/views/', 'scripts/', 'docs/openapi/', 'security/', 'performance/')
SHARED_FILES = frozenset({
    'composer.json', 'composer.lock', 'phpunit.xml', 'phpstan.neon',
    'package.json', 'package-lock.json', 'vite.config.js', 'tsconfig.json',
    'playwright.config.ts', 'eslint.config.js', 'vitest.config.ts', '.node-version',
})
PHP_CHECKS = ('backend-quality', 'backend-tests', 'database-tests', 'api-contract')


def is_object_id(value):
    return isinstance(value, str) and OBJECT_ID.fullmatch(value) is not None


def valid_path(path):
    return (isinstance(path, str) and bool(path) and '\\' not in path
            and not any(ord(char) < 32 or ord(char) == 127 for char in path)
            and not any(part in {'', '.', '..'} for part in path.split('/')))


def valid_tree(files):
    return isinstance(files, dict) and bool(files) and all(
        valid_path(path) and isinstance(entry, str) and ENTRY.fullmatch(entry)
        for path, entry in files.items()
    )


def changed_paths(before, after):
    return {path for path in before.keys() | after.keys() if before.get(path) != after.get(path)}


def path_kind(path, before, after):
    entries = [entry for entry in (before, after) if entry is not None]
    if any(not entry.startswith('100644:') for entry in entries):
        return 'non-regular-or-mode-change'
    if path in PROSE:
        return 'prose'
    if BROWSER_TEST.fullmatch(path):
        return 'browser-test'
    if SPA.fullmatch(path) and not path.endswith(('.d.ts', '.config.ts', '.generated.ts')):
        return 'browser-source'
    if path.startswith(BACKEND):
        return 'backend'
    if path.startswith(SHARED) or path in SHARED_FILES or path.startswith('.env'):
        return 'shared'
    return 'unknown'


def classify(before, after):
    if not valid_tree(before) or not valid_tree(after):
        return 'unavailable', []
    changes = [
        {'path': path, 'before': before.get(path), 'after': after.get(path),
         'kind': path_kind(path, before.get(path), after.get(path))}
        for path in sorted(changed_paths(before, after))
    ]
    kinds = {change['kind'] for change in changes}
    browser = {'browser-source', 'browser-test'}
    if not kinds or kinds == {'prose'}:
        scope = 'equivalent'
    elif kinds <= browser | {'prose'} and not any(
        change['kind'] == 'prose' and None in (change['before'], change['after']) for change in changes
    ):
        # A simultaneous prose add/delete could be a rename across input boundaries.
        scope = 'frontend-only'
    elif kinds == {'backend'}:
        scope = 'backend-only'
    else:
        scope = 'mixed-or-unknown'
    return scope, changes


def decision_report(reference, candidate, before, after):
    scope, changes = classify(before, after)
    if any(not is_object_id(item.get(key)) for item in (reference, candidate) for key in ('commit', 'tree')):
        scope, changes = 'unavailable', []
    return {
        'schema': 1, 'reference': reference, 'candidate': candidate, 'classification': scope,
        'changed_count': len(changes), 'changes': changes[:50],
        'checks': dict.fromkeys(PHP_CHECKS, 'proof-required' if scope == 'frontend-only' else 'fresh'),
    }
