"""Check immutable action references in workflow and composite-action manifests."""

from pathlib import Path
import re
import unittest


GITHUB = Path(__file__).resolve().parents[2] / ".github"
USES = re.compile(r"""^[ \t]*(?:-[ \t]+)?(?:uses|'uses'|"uses")[ \t]*:[ \t]*(.*)$""")
PINNED_ACTION = re.compile(r"[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.-]+)+@[0-9a-fA-F]{40}\Z")


def manifest_paths():
    return sorted(
        [*GITHUB.glob("workflows/*.yml"), *GITHUB.glob("workflows/*.yaml"),
         *GITHUB.glob("actions/**/action.yml"), *GITHUB.glob("actions/**/action.yaml")]
    )


def action_references(path):
    for line_number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if match := USES.fullmatch(line):
            reference = re.split(r"[ \t]+#", match[1], maxsplit=1)[0].strip()
            if len(reference) >= 2 and reference[0] in ("'", '"') and reference[-1] == reference[0]:
                reference = reference[1:-1]
            yield line_number, reference


class ActionPinsTest(unittest.TestCase):
    def test_external_actions_are_pinned_to_full_commit_shas(self):
        for path in manifest_paths():
            for line, reference in action_references(path):
                if reference.startswith("./"):
                    continue
                with self.subTest(manifest=path.relative_to(GITHUB), line=line):
                    self.assertRegex(reference, PINNED_ACTION,
                                     "Use a full 40-character commit SHA for external actions.")
