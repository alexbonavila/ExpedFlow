import copy
import hashlib
import io
import json
import os
import shutil
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

from mutation import (
    ROOT, SUPPORT, aggregate, combine, context, decisions, decode, execute_with_preparation_budget,
    history_index, identity_index, mutation_index, partition, plan, read_plan, worker_matrix, write_json,
)
from mutation_history import accepted_pr_heads, eligible_run, verified_tree
from mutation_recovery import execution_digest, recover
from mutation_impact import digest, file_reasons, snapshot_environment


class MutationAggregationTest(unittest.TestCase):
    def setUp(self):
        self.context = {"commit": "candidate", "configuration": "config", "run": "12", "attempt": "1"}
        self.inventory = [{
            "id": f"{index:064x}", "file": "routes/api.php",
            "mutator": "Pest\\Mutate\\Mutators\\Logical\\LogicalAndAllSubExprNegation",
            "start": index, "end": index, "mutated_sha256": f"{index:064x}",
        } for index in range(1, 22)]
        indexed = mutation_index(self.inventory)
        snapshot = {"files": {"routes/api.php": "blob"}, "environment": "a" * 64}
        fresh, reused, estimates = decisions(indexed, snapshot, None, self.context, "full")
        shards, loads = partition(indexed, 4, estimates)
        self.plan = {
            "schema": 2, "context": self.context, "count": 4, "inventory": self.inventory,
            "mode": "full", "snapshot": snapshot, "history": None, "lineage": {"head": "candidate", "base": ""},
            "pending": fresh, "reused": reused, "estimates": estimates, "planning_seconds": 1,
            "shards": shards, "estimated_cost": loads,
        }
        self.reports = {}
        for shard, ids in shards.items():
            generated = [indexed[identifier] for identifier in ids]
            self.reports[int(shard)] = {
                "schema": 2, "context": self.context, "plan_sha256": "digest", "shard": int(shard),
                "exit_code": 0, "wall_seconds": float(shard) * 10, "generated": generated,
                "executed_at": "2026-11-28T01:00:00+00:00", "preparation_seconds": 1,
                "outcomes": [record | {
                    "native_id": record["id"][-16:], "result": "tested", "seconds": 1,
                    "infrastructure_failure": None,
                } for record in generated],
            }

    def reconcile(self):
        return aggregate(self.plan, self.reports, "digest", self.context)

    def retry(self, attempt="2", jobs=None, archive=None, log=None, change=None):
        retry = copy.deepcopy(self.plan)
        retry["context"]["attempt"] = attempt
        retry["planning_seconds"] = 2
        if change:
            change(retry)
        for report in self.reports.values():
            if report["plan_sha256"] == "digest":
                report["plan_sha256"] = "a" * 64
        archives = {}
        for shard, report in self.reports.items():
            stream = io.BytesIO()
            with ZipFile(stream, "w") as zipped:
                zipped.writestr("mutation-shard/report.json", json.dumps(report))
            archives[shard] = stream.getvalue()

        def request(path, *parameters, binary=False):
            if path.startswith("runs/12/attempts/"):
                prior = int(path.split("/")[3])
                names = ["mutation-plan"] + [f"mutation-shards ({key})" for key in self.plan["shards"]]
                listing = [{"name": name, "runner_id": index + 10, "created_at": "2026-12-14T07:00:00Z",
                            "started_at": "2026-12-14T07:00:01Z", "completed_at": "2026-12-14T07:01:00Z",
                            "run_id": 12, "run_attempt": prior, "id": 100 + index,
                            "head_sha": "candidate", "status": "completed", "conclusion": "success"}
                           for index, name in enumerate(names)]
                if jobs:
                    jobs(listing, prior)
                return {"jobs": listing, "total_count": len(listing)}
            if path == "runs/12/artifacts":
                name = parameters[0].removeprefix("name=")
                shard = int(name.split("-")[2])
                blob = archives[shard]
                item = {"id": shard, "name": name, "expired": False, "size_in_bytes": len(blob),
                        "digest": "sha256:" + hashlib.sha256(blob).hexdigest(),
                        "workflow_run": {"id": 12, "head_sha": "candidate", "repository_id": 7,
                                         "head_repository_id": 7}}
                items = [item]
                if archive and shard == 1:
                    archive(items)
                return {"artifacts": items, "total_count": len(items)}
            self.assertTrue(binary)
            if path.startswith("artifacts/"):
                return archives[int(path.split("/")[1])]
            shard = int(path.split("/")[1]) - 100
            if shard == 0:
                return f"EXPEDFLOW_PLAN_SHA256 {execution_digest(self.plan)} {'a' * 64}".encode()
            line = f"EXPEDFLOW_SHARD_SHA256 {execution_digest(self.plan)} {digest(self.reports[shard])}"
            return (log(line) if log and shard == 1 else line).encode()

        with patch.dict(os.environ, GH_TOKEN="test", GITHUB_REPOSITORY="owner/project",
                        GITHUB_REPOSITORY_ID="7", GITHUB_EVENT_NAME="workflow_dispatch"), \
                patch("mutation_recovery.Actions.get", side_effect=request), patch("mutation_recovery.print"):
            retry["recovery"] = recover(retry, mutation_index(self.inventory))
        return retry

    def test_partial_retry_preserves_original_attempt_and_requires_every_other_worker(self):
        def jobs(listing, attempt):
            listing[2]["conclusion"] = "failure"
            listing[3]["conclusion"] = "cancelled"
            listing.pop()

        plan = self.retry(jobs=jobs)
        self.assertEqual(list(plan["recovery"]), ["1"])
        self.assertEqual(worker_matrix(plan), ([2, 3, 4], "yes"))
        reports = {key: report | {"context": plan["context"], "plan_sha256": "new"}
                   for key, report in self.reports.items() if key != 1}
        result = aggregate(plan, reports, "new", plan["context"])
        self.assertEqual((result["evaluated"], result["reused"]), (21, 0))
        self.assertEqual(result["recovery"]["1"]["job"], 101)
        for row in result["results"]:
            self.assertEqual(row["origin"]["attempt"], "1" if row["id"] in plan["shards"]["1"] else "2")
        for invalid in ({}, self.reports):
            with self.assertRaises(ValueError):
                aggregate(plan, invalid, "new", plan["context"])

    def test_single_remaining_worker_download_has_no_outer_artifact_directory(self):
        plan = self.retry(jobs=lambda jobs, _: jobs[3].update(conclusion="cancelled"))
        self.assertEqual(worker_matrix(plan), ([3], "yes"))
        with tempfile.TemporaryDirectory() as tmp, patch("mutation.context", return_value=plan["context"]), \
                patch("mutation.print"), patch.dict(os.environ, GITHUB_STEP_SUMMARY=""):
            root = Path(tmp)
            path = root / "plan.json"
            write_json(path, plan)
            report = self.reports[3] | {"plan_sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                                        "context": plan["context"]}
            reports = root / "reports"
            inner = reports / "mutation-shard"
            inner.mkdir(parents=True)
            write_json(inner / "report.json", report)
            result = combine(path, reports, root / "result.json")
            self.assertTrue(result["passed"])
            self.assertEqual(len(result["recovery"]), 3)
            write_json(reports / "report.json", report)
            with self.assertRaisesRegex(ValueError, "report paths"):
                combine(path, reports, root / "result.json")

    def test_retry_planner_binds_original_coverage_checksum_context_and_runtime(self):
        current = self.context | {"attempt": "2"}
        impact = {"context": self.context, "runtime": {"php": "test"}, "routes": [],
                  "coverage": {"files": {"routes/api.php": {}}}}
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, GITHUB_REPOSITORY="owner/project",
                GITHUB_OUTPUT="", MUTATION_IMPACT_ATTEMPT="1", MUTATION_IMPACT_SHA256=digest(impact)), \
                patch("mutation.context", return_value=current), patch("mutation.runtime", return_value=impact["runtime"]), \
                patch("mutation.subprocess.check_output", return_value=json.dumps(self.inventory)), \
                patch("mutation.tree_files", return_value={}), patch("mutation.work_recipe", return_value={}), \
                patch("mutation.lineage", return_value=self.plan["lineage"]), patch("mutation.print"), \
                patch("mutation.discover", return_value=(None, None, {})), patch("mutation.recover", return_value={}), \
                patch("mutation.source_job", return_value={"run_attempt": 1}) as producer, \
                patch("mutation.logged_checksum", return_value=digest(impact)):
            path, output = Path(tmp) / "impact.json", Path(tmp) / "plan.json"
            write_json(path, impact)
            plan(output, 4, "full", path)
            self.assertEqual(read_plan(output)[0]["context"], current)
            producer.return_value = {"run_attempt": 2}
            with self.assertRaisesRegex(ValueError, "provenance"):
                plan(output, 4, "full", path)
            for change in ({"runtime": {}}, {"routes": ["unexpected"]}, {"context": current}, {}):
                write_json(path, impact | change if change else {})
                with self.assertRaises(ValueError):
                    plan(output, 4, "full", path)

    def test_retry_one_worker_uses_retained_plan_and_original_worker_attempts(self):
        plan = self.plan | {"recovery": {}}
        current = self.context | {"attempt": "3"}
        retained = self.retry()["recovery"]
        del retained["3"]
        with tempfile.TemporaryDirectory() as tmp, patch("mutation.context", return_value=current), \
                patch.dict(os.environ, GITHUB_STEP_SUMMARY="", GITHUB_REPOSITORY="owner/project",
                           MUTATION_PLAN_ATTEMPT="1"), patch("mutation.print"):
            root = Path(tmp)
            path = root / "plan.json"
            write_json(path, plan)
            checksum = hashlib.sha256(path.read_bytes()).hexdigest()
            for proof in retained.values():
                proof["plan_sha256"] = checksum
                proof["report"]["plan_sha256"] = checksum
                proof["report_sha256"] = digest(proof["report"])
            reports = root / "reports"
            inner = reports / "mutation-shard"
            inner.mkdir(parents=True)
            write_json(inner / "report.json", self.reports[3] | {"plan_sha256": checksum, "context": current})

            def source(_api, run, attempt, head, name):
                self.assertEqual((run, attempt, head), (12, 3, "candidate"))
                return {"run_attempt": 3 if name == "mutation-shards (3)" else 1}

            def read(_api, _job, shard, plan_hash, plan_checksum):
                self.assertEqual((plan_hash, plan_checksum), (execution_digest(plan), checksum))
                return retained[str(shard)]

            with patch("mutation_recovery.source_job", side_effect=source), \
                    patch("mutation_recovery.logged_checksum", return_value=checksum), \
                    patch("mutation_recovery.read_worker", side_effect=read):
                result = combine(path, reports, root / "result.json")
                self.assertEqual((result["plan_attempt"], result["retained_workers"]), ("1", 3))
                self.assertEqual(result["context"], current)
                self.assertEqual(plan["context"]["attempt"], "1")
                for row in result["results"]:
                    self.assertEqual(row["origin"]["attempt"], "3" if row["id"] in plan["shards"]["3"] else "1")
                with patch("mutation_recovery.logged_checksum", return_value="b" * 64), \
                        self.assertRaisesRegex(ValueError, "planner provenance"):
                    combine(path, reports, root / "result.json")

    def test_repeat_retry_requires_direct_worker_proof_and_preserves_threshold(self):
        def jobs(listing, attempt):
            if attempt == 2:
                del listing[1:]

        for row in self.reports[1]["outcomes"]:
            row["result"] = "untested"
        plan = self.retry(attempt="3", jobs=jobs)
        self.assertEqual(len(plan["recovery"]), 4)
        self.assertEqual(worker_matrix(plan), ([], "recovered"))
        self.assertEqual(worker_matrix({"shards": {}, "recovery": {}}), ([], "no"))
        result = aggregate(plan, {}, "new", plan["context"])
        self.assertFalse(result["passed"])
        self.assertLess(result["fresh_score"], 80)
        self.assertEqual(result["score"], result["fresh_score"])
        plan["recovery"]["1"]["report"]["outcomes"][0]["result"] = "tested"
        with self.assertRaisesRegex(ValueError, "provenance"):
            aggregate(plan, {}, "new", plan["context"])

    def test_retry_rejects_changed_execution_inputs_and_unsuccessful_planner(self):
        for change in (
            lambda p: p["context"].update(configuration="different"),
            lambda p: p["context"].update(commit="different"),
            lambda p: p["lineage"].update(tree="different"),
            lambda p: p["snapshot"].update(coverage={"changed": True}),
            lambda p: p["inventory"][0].update(mutated_sha256="b" * 64),
            lambda p: p["shards"]["1"].reverse(),
            lambda p: p.update(mode="incremental"),
            lambda p: p.update(timings={"different": 3}),
        ):
            self.assertEqual(self.retry(change=change)["recovery"], {})
        self.assertEqual(self.retry(jobs=lambda j, _: j[0].update(conclusion="failure"))["recovery"], {})

    def test_retry_discard_only_unverified_shards(self):
        for options in (
            {"archive": lambda items: items.append(items[0])},
            {"archive": lambda items: items[0].update(expired=True)},
            {"archive": lambda items: items[0].update(digest="sha256:" + "f" * 64)},
            {"archive": lambda items: items[0]["workflow_run"].update(head_repository_id=8)},
            {"archive": lambda items: items[0]["workflow_run"].update(id=11)},
            {"log": lambda line: ""},
            {"log": lambda line: line + line},
            {"log": lambda line: line[:-1]},
            {"jobs": lambda j, _: j.append(j[1])},
            {"jobs": lambda j, _: j[1].update(head_sha="stale")},
            {"jobs": lambda j, _: j[1].update(run_attempt=2)},
        ):
            self.assertEqual(set(self.retry(**options)["recovery"]), {"2", "3", "4"})

    def test_retry_reconciles_even_when_job_and_receipt_match(self):
        for change in (
            lambda r: r.update(exit_code=124),
            lambda r: r.update(plan_sha256="b" * 64),
            lambda r: r.update(preparation_seconds=1501, wall_seconds=1502),
            lambda r: r["outcomes"].pop(),
            lambda r: r["generated"].pop(),
            lambda r: r["outcomes"][0].update(infrastructure_failure="database"),
            lambda r: r["outcomes"][0].update(result="timeout"),
            lambda r: r["outcomes"][0].update(native_id=r["outcomes"][1]["native_id"]),
            lambda r: r.update(context=r["context"] | {"run": "11"}),
            lambda r: r.update(shard=2),
        ):
            with patch.dict(self.reports, {1: copy.deepcopy(self.reports[1])}):
                change(self.reports[1])
                self.assertEqual(set(self.retry()["recovery"]), {"2", "3", "4"})

    def test_recovery_reschedules_both_workers_with_conflicting_ids(self):
        self.reports[2]["outcomes"][0]["native_id"] = self.reports[1]["outcomes"][0]["native_id"]
        self.assertEqual(set(self.retry()["recovery"]), {"3", "4"})

    def test_first_attempt_or_fork_never_reads_prior_shards(self):
        with patch.dict(os.environ, GH_TOKEN="test", GITHUB_REPOSITORY="owner/project",
                        GITHUB_EVENT_NAME="pull_request", MUTATION_TRUSTED_BRANCH=""), \
                patch("mutation_recovery.Actions.get") as api:
            self.assertEqual(recover(self.plan, {}), {})
            self.context["attempt"] = "2"
            self.assertEqual(recover(self.plan, {}), {})
            api.assert_not_called()

    def test_recovery_rejects_duplicate_sources_and_unbound_plan_downloads(self):
        plan = self.retry()
        for field in ("job", "artifact"):
            with patch.dict(plan["recovery"]["2"], {field: plan["recovery"]["1"][field]}):
                with self.assertRaisesRegex(ValueError, "Duplicate"):
                    aggregate(plan, {}, "new", plan["context"])
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "plan.json"
            write_json(path, plan)
            with patch.dict(os.environ, MUTATION_PLAN_SHA256=hashlib.sha256(path.read_bytes()).hexdigest()):
                self.assertEqual(read_plan(path)[0], plan)
                write_json(path, self.plan)
                with self.assertRaisesRegex(ValueError, "planner output"):
                    read_plan(path)

    def test_deterministic_work_distribution_at_four_and_eight_runners(self):
        inventory = identity_index(self.inventory)
        for count in (4, 8):
            shards, loads = partition(inventory, count)
            self.assertEqual((shards, loads), partition(dict(reversed(list(inventory.items()))), count))
            self.assertCountEqual([item for shard in shards.values() for item in shard], inventory)
            self.assertLessEqual(max(loads.values()) - min(loads.values()), 4)

    def test_sixteen_workers_partition_complete_inventory(self):
        inventory = {str(i): {} for i in range(64)}
        costs = dict.fromkeys(inventory, 120)
        shards, loads = partition(inventory, 16, costs)
        self.assertEqual(len(shards), 16)
        self.assertCountEqual([item for shard in shards.values() for item in shard], inventory)
        self.assertEqual(set(loads.values()), {480})

    def test_preparation_budget_rejects_slow_process_and_accepts_generated_marker(self):
        with tempfile.TemporaryDirectory() as temporary:
            marker = Path(temporary) / "generated.json"
            command = [sys.executable, "-c", "import time; time.sleep(20)"]
            self.assertEqual(execute_with_preparation_budget(command, os.environ.copy(), marker, .1), 124)
            self.assertFalse(marker.exists())
            command = [sys.executable, "-c",
                       "from pathlib import Path; import sys; Path(sys.argv[1]).touch()", str(marker)]
            self.assertEqual(execute_with_preparation_budget(command, os.environ.copy(), marker, 10), 0)
            self.assertTrue(marker.exists())

    def test_global_score_counts_every_outcome_including_uncovered(self):
        for record, outcome in zip(self.reports[1]["outcomes"], ["untested", "untested", "uncovered", "uncovered"]):
            record["result"] = outcome

        result = self.reconcile()

        self.assertEqual(result["counts"], {"tested": 17, "untested": 2, "uncovered": 2, "timeout": 0})
        self.assertAlmostEqual(result["score"], 17 / 21 * 100)
        self.assertTrue(result["passed"])
        self.assertEqual(result["runner_seconds"], 100)
        self.assertEqual(result["worker_utilization"], 100 / (4 * 40))

    def test_below_threshold_never_passes(self):
        for record in self.reports[1]["outcomes"][:5]:
            record["result"] = "untested"

        self.assertFalse(self.reconcile()["passed"])

    def test_missing_report_fails(self):
        del self.reports[3]
        with self.assertRaisesRegex(ValueError, "reports are missing"):
            self.reconcile()

    def test_duplicate_inventory_id_fails(self):
        self.inventory.append(self.inventory[0])
        with self.assertRaisesRegex(ValueError, "Duplicate mutation ID"):
            self.reconcile()

    def test_duplicate_outcome_id_fails(self):
        self.reports[1]["outcomes"].append(self.reports[1]["outcomes"][0])
        with self.assertRaisesRegex(ValueError, "Duplicate mutation ID"):
            self.reconcile()

    def test_duplicate_native_id_fails_across_shards(self):
        self.reports[2]["outcomes"][0]["native_id"] = self.reports[1]["outcomes"][0]["native_id"]
        with self.assertRaisesRegex(ValueError, "Duplicate native Pest"):
            self.reconcile()

    def test_incomplete_inventory_or_shard_assignment_fails(self):
        for field in ("generated", "outcomes"):
            with self.subTest(field=field):
                saved = self.reports[2][field].pop()
                with self.assertRaisesRegex(ValueError, "complete assignment|unexpected outcomes"):
                    self.reconcile()
                self.reports[2][field].append(saved)

        self.plan["shards"]["2"].pop()
        with self.assertRaisesRegex(ValueError, "assignment is incomplete"):
            self.reconcile()

    def test_invalid_or_infrastructure_outcomes_fail(self):
        original = self.reports[2]["outcomes"][0]
        for errors, message in [
            ({"result": "none"}, "Invalid Pest outcome"),
            ({"seconds": float("inf")}, "Invalid duration"),
            ({"infrastructure_failure": "Database connection refused"}, "Infrastructure failure"),
            ({"result": "timeout"}, "Unverified mutation timeout"),
        ]:
            with self.subTest(errors=errors):
                self.reports[2]["outcomes"][0] = original | errors
                with self.assertRaisesRegex(ValueError, message):
                    self.reconcile()

    def test_failed_pest_process_fails(self):
        self.reports[4]["exit_code"] = 2
        with self.assertRaisesRegex(ValueError, "Pest execution failed"):
            self.reconcile()

    def test_candidate_configuration_attempt_and_manifest_must_match(self):
        original = copy.deepcopy(self.reports[4])
        for field in ("commit", "configuration", "run", "attempt"):
            with self.subTest(field=field):
                self.reports[4]["context"] = self.context | {field: "stale"}
                with self.assertRaisesRegex(ValueError, "does not match"):
                    self.reconcile()
                self.reports[4] = copy.deepcopy(original)

        self.reports[4]["plan_sha256"] = "different"
        with self.assertRaisesRegex(ValueError, "does not match"):
            self.reconcile()

    def test_artifact_layout_and_below_threshold_step_failure(self):
        current_context = context()
        self.plan["context"] = current_context
        self.plan["recovery"] = {}
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            manifest = directory / "plan.json"
            write_json(manifest, self.plan)
            digest = hashlib.sha256(manifest.read_bytes()).hexdigest()
            reports = directory / "reports"
            for shard, report in self.reports.items():
                report["context"] = current_context
                report["plan_sha256"] = digest
                path = reports / f"mutation-shard-{shard}-attempt-{current_context['attempt']}" / "mutation-shard"
                path.mkdir(parents=True)
                if shard == 1:
                    for outcome in report["outcomes"]:
                        outcome["result"] = "untested"
                write_json(path / "report.json", report)

            result = directory / "summary.json"
            with self.assertRaisesRegex(ValueError, "below the required threshold"):
                combine(manifest, reports, result)
            self.assertFalse(decode(result.read_bytes())["passed"])

    def test_invalid_json_does_not_accept_duplicate_or_nonfinite_fields(self):
        for content in ('{"result":"none","result":"tested"}', '{"seconds":NaN}'):
            with self.subTest(content=content), self.assertRaises(ValueError):
                decode(content)


    def test_unexpected_generated_or_outcome_id_fails(self):
        for field in ("generated", "outcomes"):
            with self.subTest(field=field):
                old_record = self.reports[2][field][0]
                self.reports[2][field][0] = old_record | {"id": "f" * 64}
                with self.assertRaisesRegex(ValueError, "complete assignment|unexpected outcomes"):
                    self.reconcile()
                self.reports[2][field][0] = old_record

def tracked(label):
    return '100644:' + hashlib.sha1(label.encode()).hexdigest()


class IncrementalMutationTest(unittest.TestCase):
    def setUp(self):
        self.a = "app/Http/Controllers/Alpha.php"
        self.b = "app/Http/Controllers/Beta.php"
        self.c = "app/Http/Controllers/Caller.php"
        self.ta = "tests/Feature/AlphaTest.php"
        self.tb = "tests/Feature/BetaTest.php"
        self.snapshot = {
            "files": dict.fromkeys((self.a, self.b, self.c, self.ta, self.tb), tracked("original")),
            "environment": "a" * 64, "references": {self.a: [self.c]},
            "recipe": {"workflow": "same-proven-semantic-workflow"},
            "coverage": {"tests": [self.ta, self.tb], "files": {
                self.a: {self.ta: "hits-a"}, self.b: {self.tb: "hits-b"}, self.c: {},
            }},
        }
        self.current = copy.deepcopy(self.snapshot)
        self.execution = context() | {"run": "67", "attempt": "1"}
        self.inventory = mutation_index([
            {"file": source, "id": f"{i:064x}", "start": 5, "end": 5,
             "mutator": "Pest\\Mutate\\Mutators\\Removal",
             "mutated_sha256": f"{i + 50:064x}"}
            for i, source in enumerate((self.a, self.b, self.c), 1)
        ])
        base, reports = self.manifest(self.snapshot, None, "full")
        self.history = aggregate(base, reports, "digest", self.execution)
        self.execution = self.execution | {"run": "68"}

    def manifest(self, snapshot, history, mode):
        pending, reused, estimates = decisions(self.inventory, snapshot, history, self.execution, mode)
        shards, loads = partition({i: self.inventory[i] for i in pending}, 8, estimates)
        plan = {"schema": 2, "mode": mode, "snapshot": snapshot, "history": history,
                "context": self.execution, "count": 8, "inventory": list(self.inventory.values()),
                "pending": pending, "reused": reused, "estimates": estimates, "shards": shards,
                "estimated_cost": loads, "planning_seconds": 0,
                "lineage": {"head": self.execution["commit"], "base": ""}}
        reports = {}
        for shard, ids in shards.items():
            entries = [self.inventory[i] for i in ids]
            reports[int(shard)] = {
                "schema": 2, "context": self.execution, "plan_sha256": "digest", "shard": int(shard),
                "exit_code": 0, "wall_seconds": 2, "preparation_seconds": 1,
                "executed_at": "2026-11-28T01:00:00+00:00", "generated": entries,
                "outcomes": [row | {"result": "tested", "infrastructure_failure": None,
                                    "seconds": 1, "native_id": row["id"][-16:]} for row in entries],
            }
        return plan, reports

    def test_identical_docs_and_orchestration_candidates_have_proven_zero_work(self):
        for changes in ({}, {"docs/CI.md": tracked("docs")}, {".github/workflows/phase-b.yml": tracked("timeout")}):
            with self.subTest(changes=changes):
                current = self.snapshot | {"files": self.snapshot["files"] | changes}
                plan, reports = self.manifest(current, self.history, "incremental")
                result = aggregate(plan, reports, "digest", self.execution)
                self.assertEqual(plan["shards"], {})
                self.assertEqual((result["evaluated"], result["reused"], result["fresh_score"]), (0, 3, None))
                self.assertTrue(result["passed"])
                self.assertTrue(all(row["origin"]["run"] == "67" for row in result["results"]))

    def test_frontend_only_change_reconciles_the_entire_inventory_without_workers(self):
        self.current["files"]["resources/js/spa/AppShell.vue"] = tracked("changed browser view")
        plan, reports = self.manifest(self.current, self.history, "incremental")
        result = aggregate(plan, reports, "digest", self.execution)
        self.assertFalse(plan["shards"])
        self.assertEqual((result["total"], result["evaluated"], result["reused"]), (3, 0, 3))
        self.assertTrue(result["passed"])
        self.assertEqual({row["origin"]["run"] for row in result["results"]}, {"67"})

    def test_changed_dependency_invalidates_uncovered_caller_without_retesting_unrelated_source(self):
        self.current["files"][self.a] = tracked("changed")
        reasons = file_reasons(self.snapshot, self.current, {self.a, self.b, self.c})
        self.assertEqual(reasons, {self.a: "source-changed", self.b: "verified-equivalent",
                                   self.c: "application-dependency-changed"})
        plan, reports = self.manifest(self.current, self.history, "incremental")
        result = aggregate(plan, reports, "digest", self.execution)
        self.assertEqual((result["evaluated"], result["reused"], result["total"]), (2, 1, 3))
        self.assertEqual(len(plan["shards"]), 1)
        self.assertEqual({r["file"]: r["origin"]["run"] for r in result["results"]},
                         {self.a: "68", self.b: "67", self.c: "68"})
        reports[1]["outcomes"][0]["result"] = "untested"
        result = aggregate(plan, reports, "digest", self.execution)
        self.assertFalse(result["passed"])
        self.assertEqual(result["fresh_score"], 50)

    def test_new_deleted_and_renamed_sources_do_not_transfer_outcomes(self):
        destination = "app/Http/Controllers/Renamed.php"
        removed = next(key for key, row in self.inventory.items() if row["file"] == self.a)
        old_row = self.inventory.pop(removed)
        del self.current["files"][self.a]
        self.current["files"][destination] = tracked("original")
        self.inventory["e" * 64] = old_row | {"id": "e" * 64, "file": destination}
        plan, reports = self.manifest(self.current, self.history, "incremental")
        result = aggregate(plan, reports, "digest", self.execution)
        self.assertNotIn(removed, plan["pending"] | plan["reused"])
        self.assertIn("e" * 64, plan["pending"])
        self.assertEqual(result["total"], 3)

    def test_relevant_test_edits_deletions_additions_and_coverage_changes(self):
        current = self.current
        current["files"][self.ta] = tracked("weaker")
        sources = {self.a, self.b, self.c}
        self.assertEqual(file_reasons(self.snapshot, current, sources)[self.a], "relevant-test-or-dependency-changed")
        self.assertEqual(file_reasons(self.snapshot, current, sources)[self.b], "verified-equivalent")
        del current["files"][self.ta]
        current["coverage"]["tests"].remove(self.ta)
        current["coverage"]["files"][self.a] = {}
        self.assertEqual(file_reasons(self.snapshot, current, sources)[self.a], "test-coverage-changed")
        new_test = "tests/Feature/NewTest.php"
        current["files"][new_test] = tracked("new")
        current["coverage"]["tests"].append(new_test)
        current["coverage"]["files"][self.c] = {new_test: "newly-covered"}
        self.assertEqual(file_reasons(self.snapshot, current, sources)[self.c], "test-coverage-changed")

    def test_shared_fixture_dataset_bootstrap_and_configuration_invalidate_the_inventory(self):
        for path in ("tests/Fixtures/scenario.json", "tests/Pest.php", "config/app.php", "database/migrations/new.php",
                     "app/Policies/Shared.php", "lang/en/messages.php"):
            with self.subTest(path=path):
                current = self.snapshot | {"files": self.snapshot["files"] | {path: tracked("changed")}}
                self.assertEqual(set(file_reasons(self.snapshot, current, {self.a, self.b}).values()),
                                 {"shared-or-unattributed-input-changed"})

    def test_additive_literal_route_keeps_existing_prefixes_reusable(self):
        old_route = ["api/v1/alpha", ["GET", "HEAD"], "Alpha", ["api"], {}, None]
        api = "routes/api.php"
        module = "routes/new-module.php"
        self.snapshot["files"][api] = tracked("old")
        self.snapshot["route_sources"] = {api: "<?php\n    require __DIR__.'/alpha.php';\n"}
        self.snapshot["routes"] = [old_route]
        current = copy.deepcopy(self.snapshot)
        current["files"] |= {api: tracked("new"), module: tracked("new")}
        current["route_sources"][api] += "    require __DIR__.'/new-module.php';\n"
        current["route_sources"][module] = "<?php\nuse Foo\\Widget;\nRoute::get('widgets', [Widget::class, 'index']);\n"
        current["routes"].append(["api/v1/widgets", ["GET", "HEAD"], "Widget@index", ["api"], {}, None])
        self.assertEqual(file_reasons(self.snapshot, current, {self.a, api, module}),
                         {self.a: "verified-equivalent", api: "source-changed", module: "source-changed"})
        current["routes"][1][0] = "api/v1/alpha/widgets"
        self.assertEqual(file_reasons(self.snapshot, current, {self.a})[self.a], "shared-or-unattributed-input-changed")

    def test_missing_runtime_and_dependency_evidence_requires_fresh_execution(self):
        for history, environment in ((None, "a" * 64), (self.history, "b" * 64)):
            with self.subTest(environment=environment):
                self.current["environment"] = environment
                plan, _ = self.manifest(self.current, history, "incremental")
                self.assertEqual(set(plan["pending"]), set(self.inventory))
        self.assertNotEqual(snapshot_environment({"composer.lock": "a"}, {}, []),
                            snapshot_environment({"composer.lock": "b"}, {}, []))

    def test_timing_hints_balance_fresh_work_without_reusing_outcomes(self):
        self.current["environment"] = "b" * 64
        identifier = next(iter(self.inventory))
        pending, reused, estimates = decisions(self.inventory, self.current, None, self.execution,
                                               "full", {identifier: 123.2})
        self.assertEqual(set(pending), set(self.inventory))
        self.assertEqual(reused, {})
        self.assertEqual(estimates[identifier], 124)
        with self.assertRaisesRegex(ValueError, "timing hints"):
            decisions(self.inventory, self.current, None, self.execution, "full", {"unknown": 10})
        with self.assertRaisesRegex(ValueError, "timing hints"):
            decisions(self.inventory, self.current, None, self.execution, "full", {identifier: float("inf")})

    def test_timing_hints_prefer_recent_measurements_and_ignore_changed_mutants(self):
        row = self.history["results"][0]
        row["seconds"] = 900
        identifier = row["id"]
        pending, _, estimates = decisions(self.inventory, self.current, self.history, self.execution,
                                           "full", {identifier: 123.2})
        self.assertEqual(set(pending), set(self.inventory))
        self.assertEqual(estimates[identifier], 124)
        row["mutated_sha256"] = "b" * 64
        _, _, estimates = decisions(self.inventory, self.current, self.history, self.execution, "full")
        self.assertLess(estimates[identifier], 900)

    def test_corrupt_incompatible_or_invalidated_history_cannot_supply_outcomes(self):
        for metadata in ({"schema": 1}, {"passed": False}):
            with self.assertRaisesRegex(ValueError, "Unsupported or unsuccessful"):
                self.manifest(self.current, self.history | metadata, "incremental")
        for corrupt in ({"origin": {}}, {"source": "forged"}, {"impact": "unknown"}, {"result": "timeout"}):
            history = copy.deepcopy(self.history)
            history["results"][0].update(corrupt)
            with self.subTest(corrupt=corrupt), self.assertRaises(ValueError):
                self.manifest(self.current, history, "incremental")
        duplicate = copy.deepcopy(self.history)
        duplicate["results"].append(duplicate["results"][0])
        with self.assertRaisesRegex(ValueError, "Duplicate mutation ID"):
            self.manifest(self.current, duplicate, "incremental")
        with patch("mutation.ancestor", return_value=False), self.assertRaisesRegex(ValueError, "outside candidate ancestry"):
            history_index(self.history, self.execution["commit"])

    def test_fresh_required_ids_and_historical_reuse_are_checked_at_aggregation(self):
        self.current["files"][self.a] = tracked("changed")
        plan, reports = self.manifest(self.current, self.history, "incremental")
        with self.assertRaisesRegex(ValueError, "reports are missing"):
            aggregate(plan, {}, "digest", self.execution)
        plan["reused"][next(iter(plan["pending"]))] = "verified-equivalent"
        with self.assertRaisesRegex(ValueError, "reuse or execution"):
            aggregate(plan, reports, "digest", self.execution)

    def test_prior_durations_deterministically_distribute_expensive_mutations(self):
        costs = {str(i): cost for i, cost in enumerate((60, 60, 55, 53, 3, 2, 1))}
        jobs = dict.fromkeys(costs)
        shards, loads = partition(jobs, 4, costs)
        self.assertEqual((shards, loads), partition(dict(reversed(list(jobs.items()))), 4, costs))
        self.assertEqual(len(shards), 4)
        self.assertEqual(len({next(worker for worker, ids in shards.items() if expensive in ids)
                              for expensive in ("0", "1", "2", "3")}), 4)
        self.assertEqual(partition({"tiny": {}}, 8, {"tiny": 1})[0], {"1": ["tiny"]})

    def test_full_mode_never_reuses_a_valid_history(self):
        plan, reports = self.manifest(self.current, self.history, "full")
        result = aggregate(plan, reports, "digest", self.execution)
        self.assertEqual((result["evaluated"], result["reused"], result["latest_full"]["run"]), (3, 0, "68"))

    def test_run_discovery_rejects_fork_other_branch_failure_and_other_workflow(self):
        repository = "owner/repo"
        run = {"id": 1, "run_attempt": 1, "workflow_id": 10, "path": ".github/workflows/phase-b.yml",
               "status": "completed", "conclusion": "success", "event": "workflow_dispatch", "head_branch": "main",
               "head_sha": self.execution["commit"], "repository": {"full_name": repository},
               "head_repository": {"full_name": repository}}
        self.assertTrue(eligible_run(run, 10, repository, self.execution, {"main"}))
        for forged in ({"head_repository": {"full_name": "fork/repo"}}, {"head_branch": "other"},
                       {"conclusion": "failure"}, {"workflow_id": 11}, {"event": "push"}):
            with self.subTest(forged=forged):
                self.assertFalse(eligible_run(run | forged, 10, repository, self.execution, {"main"}))
        evidence = self.history | {"lineage": {"head": run["head_sha"], "base": "", "tree": "0" * 40}}
        self.assertFalse(verified_tree(evidence, run, self.execution["commit"]))


    def test_accepted_pr_history_is_pinned_to_the_exact_same_repository_head_and_main_ancestry(self):
        repository = "owner/repo"
        head, merge, main, candidate = ("a" * 40, "b" * 40, "c" * 40, "d" * 40)
        pull = {
            "merged_at": "2026-11-28T01:00:00Z", "merge_commit_sha": merge,
            "head": {"ref": "feat/accepted", "sha": head, "repo": {"full_name": repository}},
            "base": {"ref": "main", "repo": {"full_name": repository}},
        }
        ancestors = {(merge, main), (merge, candidate), (head, merge), (head, candidate)}
        with patch("mutation_history.ancestor", side_effect=lambda first, second: (first, second) in ancestors):
            accepted = accepted_pr_heads([pull], repository, candidate, main)
            self.assertEqual(accepted, {("feat/accepted", head): merge})
            for invalid in (
                pull | {"merged_at": None},
                pull | {"merge_commit_sha": "e" * 40},
                pull | {"head": pull["head"] | {"repo": {"full_name": "fork/repo"}}},
                pull | {"head": pull["head"] | {"sha": "f" * 40}},
                pull | {"base": pull["base"] | {"ref": "other"}},
            ):
                self.assertEqual(accepted_pr_heads([invalid], repository, candidate, main), {})

            run = {
                "id": 41, "run_attempt": 1, "workflow_id": 10, "path": ".github/workflows/phase-b.yml",
                "status": "completed", "conclusion": "success", "event": "pull_request",
                "head_branch": "feat/accepted", "head_sha": head,
                "repository": {"full_name": repository}, "head_repository": {"full_name": repository},
            }
            execution = self.execution | {"commit": candidate}
            self.assertFalse(eligible_run(run, 10, repository, execution, {"main"}))
            self.assertTrue(eligible_run(run, 10, repository, execution, {"main"}, accepted))
            for invalid in ({"event": "workflow_dispatch"}, {"head_branch": "other"}, {"conclusion": "failure"},
                            {"head_repository": {"full_name": "fork/repo"}}):
                self.assertFalse(eligible_run(run | invalid, 10, repository, execution, {"main"}, accepted))

    def test_merged_pr_history_requires_both_the_reconstructed_and_accepted_tree(self):
        head, base, merge, tree = ("a" * 40, "b" * 40, "c" * 40, "d" * 40)
        run = {"id": 41, "run_attempt": 2, "event": "pull_request", "head_sha": head}
        history = {"context": {"run": "41", "attempt": "2", "commit": "e" * 40},
                   "lineage": {"head": head, "base": base, "tree": tree}}
        with patch("mutation_history.ancestor", return_value=True), patch("mutation_history.git", return_value=tree.encode()):
            with patch("mutation_history.tree_id", return_value=tree):
                self.assertTrue(verified_tree(history, run, merge, merge))
                self.assertFalse(verified_tree(history, run | {"run_attempt": 1}, merge, merge))
            with patch("mutation_history.tree_id", return_value="0" * 40):
                self.assertFalse(verified_tree(history, run, merge, merge))
        with patch("mutation_history.ancestor", return_value=True), patch("mutation_history.git", return_value=b"unrelated"):
            self.assertFalse(verified_tree(history, run, merge, merge))


class MutationSourceTest(unittest.TestCase):
    def test_task_read_controllers_produce_compilable_array_item_removals(self):
        controllers = [
            "app/Http/Controllers/TaskAssigneeController.php",
            "app/Http/Controllers/TaskChecklistController.php",
            "app/Http/Controllers/TaskCommentController.php",
            "app/Http/Controllers/TaskController.php",
        ]
        generated = subprocess.check_output(
            ["php", "-r", r"""
                require 'vendor/autoload.php';
                Pest\Support\Container::getInstance()->add(
                    Psr\SimpleCache\CacheInterface::class, new Pest\Mutate\Cache\NullStore
                );
                $generator = new Pest\Mutate\Support\MutationGenerator;
                foreach (Pest\Mutate\Support\FileFinder::files(array_slice($argv, 1), []) as $file) {
                    foreach ($generator->generate($file, [Pest\Mutate\Mutators\Removal\RemoveArrayItem::class]) as $mutation) {
                        echo json_encode([
                            'file' => $file->getFilename(),
                            'line' => $mutation->startLine,
                            'source' => $mutation->modifiedSource(),
                        ], JSON_THROW_ON_ERROR), PHP_EOL;
                    }
                }
            """, *controllers],
            cwd=ROOT, text=True, timeout=30,
        )
        mutations = [json.loads(line) for line in generated.splitlines()]
        self.assertEqual({item["file"] for item in mutations}, {Path(path).name for path in controllers})
        for mutation in mutations:
            with self.subTest(file=mutation["file"], line=mutation["line"]):
                result = subprocess.run(
                    ["php", "-l"], input=mutation["source"], text=True, capture_output=True, timeout=10,
                )
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


class NativeMutationIdentityTest(unittest.TestCase):
    source = """<?php
function sameLine(): array { return [null, null]; }
function differentLines(): array {
    return [
        false,
        false,
    ];
}
"""

    worker_probe = r"""
    require 'scripts/testing/mutation/bootstrap.php';

    $container = Pest\Support\Container::getInstance();
    $container->add(Psr\SimpleCache\CacheInterface::class, new Pest\Mutate\Cache\NullStore);
    $generator = $container->get(Pest\Mutate\Support\MutationGenerator::class);
    $file = new Symfony\Component\Finder\SplFileInfo('app/Collision.php', 'app', 'app/Collision.php');
    $operators = Pest\Mutate\Mutators\Sets\DefaultSet::mutators();
    $native = (new Pest\Mutate\Support\MutationGenerator)->generate($file, $operators);
    $resolved = $generator->generate($file, $operators);
    $suite = new Pest\Mutate\MutationSuite;
    foreach ($resolved as $mutation) {
        $suite->repository->add($mutation);
    }
    Pest\Mutate\Event\Facade::instance()->emitter()->finishMutationGeneration($suite);
    echo json_encode([
        'native' => array_map(fn ($mutation) => mutationIdentity($mutation) + ['native' => $mutation->id], $native),
        'resolved' => array_map(fn ($mutation) => mutationIdentity($mutation) + [
            'native' => $mutation->id, 'offset' => $mutation instanceof LocatedMutation ? $mutation->sourceOffset : null,
        ], $resolved),
    ], JSON_THROW_ON_ERROR);
    """

    def run_php(self, checkout, *arguments, **environment):
        process = subprocess.run(
            ["php", "-d", "display_errors=stderr", *arguments], cwd=checkout,
            env=dict(os.environ, **environment), capture_output=True,
        )
        self.assertEqual(process.returncode, 0, process.stderr.decode())
        return decode(process.stdout)

    def test_preserves_same_line_sites_and_the_worker_matches_portable_planning(self):
        with tempfile.TemporaryDirectory() as temporary:
            inventories = []
            for checkout_name in ("planner", "independent-worker-path"):
                checkout = Path(temporary) / checkout_name
                for directory in ("app", "routes", "bootstrap", "evidence"):
                    (checkout / directory).mkdir(parents=True)
                shutil.copytree(SUPPORT, checkout / "scripts/testing/mutation")
                (checkout / "vendor").symlink_to(ROOT / "vendor", target_is_directory=True)
                (checkout / "app/Collision.php").write_text(self.source, encoding="utf-8")
                (checkout / "bootstrap/app.php").write_text("<?php\n", encoding="utf-8")

                inventory = self.run_php(checkout, "scripts/testing/mutation/inventory.php")
                self.assertEqual(inventory, self.run_php(checkout, "scripts/testing/mutation/inventory.php"))
                inventories.append(identity_index(inventory))
                evidence = checkout / "evidence"
                selected = [row["id"] for row in inventory if row["mutator"].endswith("\\RemoveArrayItem")]
                write_json(evidence / "selection.json", {"inventory": sorted(inventories[-1]), "assigned": selected})
                result = self.run_php(checkout, "-r", self.worker_probe, EXPEDFLOW_MUTATION_EVIDENCE_DIR=str(evidence))
                native, resolved = result["native"], result["resolved"]
                self.assertEqual(len(native), len(inventory))
                self.assertEqual(len({row["native"] for row in resolved}), len(native))
                self.assertEqual(identity_index(resolved), inventories[-1])
                self.assertEqual(set(identity_index(decode((evidence / "generated.json").read_bytes()))), set(selected))

                removed = [row for row in native if row["mutator"].endswith("\\RemoveArrayItem")]
                self.assertEqual([row["start"] for row in removed], [2, 2, 5, 6])
                self.assertEqual(removed[0]["id"], removed[1]["id"])
                self.assertEqual(removed[0]["native"], removed[1]["native"])
                self.assertEqual(removed[2]["id"], removed[3]["id"])
                self.assertEqual(removed[2]["native"], removed[3]["native"])
                offsets = [row["offset"] for row in resolved if row["id"] in selected]
                first = self.source.index("null")
                self.assertEqual(offsets, [
                    first, self.source.index("null", first + 1),
                    self.source.index("false"), self.source.rindex("false"),
                ])

            self.assertEqual(*inventories)


class WorkflowGateTest(unittest.TestCase):
    binding = {"candidate": {"commit": "a" * 40, "tree": "b" * 40}, "run": "68", "attempt": "1"}

    @classmethod
    def record(cls, mode, **overrides):
        if "workers" in overrides:
            overrides.setdefault("recovered_workers", 0)
            overrides.setdefault("retained_workers", 0)
            overrides.update(plan_attempt=overrides.get("attempt", "1"), plan_sha256="c" * 64,
                             execution_sha256="d" * 64, history_sha256="e" * 64)
        else:
            overrides["runtime"] = "f" * 64
        return json.dumps(cls.binding | {"mode": mode} | overrides)

    @staticmethod
    def planner(mode, work, recovered="0", attempt="1"):
        return {"mode": mode, "work": work, "recovered": recovered, "attempt": attempt,
                "plan_sha256": "c" * 64, "execution_sha256": "d" * 64, "total": "100"}

    def test_event_requirements_and_explicit_zero_work(self):
        core = (
            "backend-quality", "backend-tests", "database-tests", "frontend-quality",
            "frontend-tests", "api-contract", "security", "codeql", "build", "e2e",
            "accessibility", "storage-integration",
        )
        mutation = ("mutation-plan", "mutation-shards", "mutation")
        extended = ("performance", "dynamic-security")
        gate = Path(__file__).with_name("quality-gate.sh")

        for event in ("workflow_dispatch", "schedule", "release", "pull_request", "push"):
            outcomes = {name: {"result": "success"} for name in core + mutation + extended}
            mode = "incremental" if event == "pull_request" else "full"
            outcomes["mutation-plan"]["outputs"] = self.planner(mode, "yes")
            outcomes["backend-quality"]["outputs"] = {"record": self.record("fresh", check="backend-quality")}
            outcomes["backend-tests"]["outputs"] = {
                "database": "passed", "contract": "passed", "mutation_policy": "enabled",
            }
            outcomes["mutation"]["outputs"] = {"record": self.record(
                mode, total=100, fresh=100, reused=0, detected=83, fresh_detected=83, workers=8
            )}
            if event in ("pull_request", "push"):
                outcomes.update({name: {"result": "skipped"} for name in extended})
            if event == "push":
                outcomes.update({name: {"result": "skipped"} for name in mutation})
            with self.subTest(event=event):
                self.assertEqual(self.run_gate(gate, event, outcomes), 0)
                for name in mutation + extended:
                    self.assertNotEqual(self.run_gate(gate, event, outcomes | {name: {"result": "failure"}}), 0)
                    self.assertNotEqual(self.run_gate(gate, event, {k: v for k, v in outcomes.items() if k != name}), 0)
                for policy in (None, "suspended-until-q", "unknown"):
                    backend = dict(outcomes["backend-tests"]["outputs"])
                    if policy is None:
                        del backend["mutation_policy"]
                    else:
                        backend["mutation_policy"] = policy
                    bad = outcomes | {"backend-tests": {"result": "success", "outputs": backend}}
                    self.assertNotEqual(self.run_gate(gate, event, bad), 0)
                if event != "workflow_dispatch":
                    self.assertNotEqual(self.run_gate(gate, event, outcomes, "incremental"), 0)
                    self.assertNotEqual(self.run_gate(gate, event, outcomes, dispatch_shards="4"), 0)
                if event != "push":
                    self.assertNotEqual(self.run_gate(gate, event, outcomes | {
                        "mutation-plan": {"result": "skipped"},
                    }), 0)
                    self.assertNotEqual(self.run_gate(gate, event, outcomes | {
                        "mutation": {"result": "cancelled"},
                    }), 0)
                    skipped = outcomes | {"mutation-shards": {"result": "skipped"}}
                    self.assertNotEqual(self.run_gate(gate, event, skipped), 0)
                    skipped["mutation-plan"] = {"result": "success", "outputs": self.planner(mode, "no")}
                    skipped["mutation"] = {"result": "success", "outputs": {"record": self.record(
                        mode, total=100, fresh=0, reused=100, detected=83, fresh_detected=0, workers=0
                    )}}
                    self.assertEqual(self.run_gate(gate, event, skipped) == 0, event == "pull_request")

    def test_suspension_requires_skipped_mutation_and_every_mandatory_check(self):
        gate = Path(__file__).with_name("quality-gate.sh")
        policy = "suspended-until-q"
        core = (
            "backend-quality", "backend-tests", "database-tests", "frontend-quality",
            "frontend-tests", "api-contract", "security", "codeql", "build", "e2e",
            "accessibility", "storage-integration",
        )
        mutation = ("mutation-plan", "mutation-shards", "mutation")
        extended = ("performance", "dynamic-security")

        for event in ("pull_request", "push", "schedule", "workflow_dispatch", "release"):
            extended_result = "skipped" if event in ("pull_request", "push") else "success"
            outcomes = {
                **dict.fromkeys(core, {"result": "success"}),
                **dict.fromkeys(mutation, {"result": "skipped"}),
                **dict.fromkeys(extended, {"result": extended_result}),
                "backend-quality": {"result": "success", "outputs": {
                    "record": self.record("fresh", check="backend-quality"),
                }},
                "backend-tests": {"result": "success", "outputs": {
                    "database": "passed", "contract": "passed", "mutation_policy": policy,
                }},
            }
            required = core + (extended if extended_result == "success" else ())
            for job in required + mutation:
                with self.subTest(event=event, missing=job):
                    missing = {key: value for key, value in outcomes.items() if key != job}
                    self.assertNotEqual(self.run_gate(gate, event, missing, policy=policy), 0)
                for result in ("failure", "cancelled", "skipped" if job in required else "success"):
                    with self.subTest(event=event, job=job, result=result):
                        bad = outcomes | {job: outcomes[job] | {"result": result}}
                        self.assertNotEqual(self.run_gate(gate, event, bad, policy=policy), 0)
            with self.subTest(event=event):
                self.assertEqual(self.run_gate(gate, event, outcomes, policy=policy), 0)
                self.assertNotEqual(self.run_gate(gate, event, outcomes, policy="unknown"), 0)
                bad = outcomes | {"backend-tests": {"result": "success", "outputs": {
                    "database": "passed", "contract": "passed", "mutation_policy": "enabled",
                }}}
                self.assertNotEqual(self.run_gate(gate, event, bad, policy=policy), 0)
                del bad["backend-tests"]["outputs"]["mutation_policy"]
                self.assertNotEqual(self.run_gate(gate, event, bad, policy=policy), 0)
                self.assertNotEqual(self.run_gate(gate, event, outcomes, policy=""), 0)
                if event == "workflow_dispatch":
                    for mode in ("full", "incremental"):
                        self.assertNotEqual(self.run_gate(gate, event, outcomes, mode, policy), 0)
                    self.assertNotEqual(self.run_gate(gate, event, outcomes, policy=policy, dispatch_shards="4"), 0)
                if extended_result == "skipped":
                    for job in extended:
                        bad = outcomes | {job: {"result": "success"}}
                        self.assertNotEqual(self.run_gate(gate, event, bad, policy=policy), 0)

    def test_reuse_requires_candidate_bound_evidence_and_successful_current_jobs(self):
        gate = Path(__file__).with_name("quality-gate.sh")
        required = (
            "backend-quality", "backend-tests", "database-tests", "api-contract", "frontend-quality",
            "frontend-tests", "security", "codeql", "build", "e2e", "accessibility", "storage-integration",
            "mutation-plan", "mutation-shards", "mutation", "performance", "dynamic-security",
        )
        reference = {"commit": "c" * 40, "tree": "d" * 40}
        decision = {"schema": 1, "candidate": self.binding["candidate"], "reference": reference,
                    "classification": "frontend-only", "checks": {"backend-quality": "proof-required"}}
        static = self.record("reused", check="backend-quality", decision=decision,
                             provenance={"run": "12", "attempt": "1", "artifact": "42", "reference": reference})
        mutation = self.record("incremental", total=100, detected=85, fresh=0, reused=100,
                               fresh_detected=0, workers=0)
        outcomes = dict.fromkeys(required, {"result": "success"})
        outcomes |= {
            "backend-quality": {"result": "success", "outputs": {"record": static}},
            "backend-tests": {"result": "success", "outputs": {
                "database": "passed", "contract": "passed", "mutation_policy": "enabled",
            }},
            "mutation-plan": {"result": "success", "outputs": self.planner("incremental", "no")},
            "mutation": {"result": "success", "outputs": {"record": mutation}},
            **dict.fromkeys(("mutation-shards", "performance", "dynamic-security"), {"result": "skipped"}),
        }
        self.assertEqual(self.run_gate(gate, "pull_request", outcomes), 0)
        for field, value in (
            ("backend-quality", {"result": "success", "outputs": {}}),
            ("backend-quality", {"result": "cancelled", "outputs": {"record": static}}),
            ("backend-tests", {"result": "success", "outputs": {"database": "passed"}}),
            ("storage-integration", {"result": "skipped"}),
            ("mutation", {"result": "success", "outputs": {"record": mutation.replace('"reused": 100', '"reused": 99')}}),
            ("mutation", {"result": "success", "outputs": {"record": mutation.replace('"detected": 85', '"detected": 79')}}),
            ("mutation", {"result": "success", "outputs": {"record": mutation.replace('"attempt": "1"', '"attempt": "2"')}}),
        ):
            with self.subTest(field=field, value=value):
                self.assertNotEqual(self.run_gate(gate, "pull_request", outcomes | {field: value}), 0)
        bad = json.loads(static) | {"candidate": {"commit": "f" * 40, "tree": "b" * 40}}
        self.assertNotEqual(self.run_gate(gate, "pull_request", outcomes | {
            "backend-quality": {"result": "success", "outputs": {"record": json.dumps(bad)}},
        }), 0)
        push = outcomes | {name: {"result": "skipped"} for name in ("mutation", "mutation-plan", "mutation-shards")}
        self.assertNotEqual(self.run_gate(gate, "push", push), 0)
        extended = outcomes | {name: {"result": "success"} for name in ("performance", "dynamic-security")}
        self.assertNotEqual(self.run_gate(gate, "workflow_dispatch", extended, "incremental"), 0)
        extended["backend-quality"] = {"result": "success", "outputs": {
            "record": self.record("fresh", check="backend-quality")
        }}
        self.assertEqual(self.run_gate(gate, "workflow_dispatch", extended, "incremental"), 0)
        self.assertNotEqual(self.run_gate(gate, "workflow_dispatch", extended, "full"), 0)

    def test_manual_choices_bind_the_mode_and_worker_limit_to_current_evidence(self):
        gate = Path(__file__).with_name("quality-gate.sh")
        jobs = (
            "backend-quality", "backend-tests", "database-tests", "frontend-quality", "frontend-tests",
            "api-contract", "security", "codeql", "build", "e2e", "accessibility", "storage-integration",
            "mutation-plan", "mutation-shards", "mutation", "performance", "dynamic-security",
        )
        event = "workflow_dispatch"
        outcomes = dict.fromkeys(jobs, {"result": "success"})
        outcomes["backend-quality"] = {"result": "success", "outputs": {
            "record": self.record("fresh", check="backend-quality"),
        }}
        outcomes["backend-tests"] = {"result": "success", "outputs": {
            "database": "passed", "contract": "passed", "mutation_policy": "enabled",
        }}
        for mode, fresh in (("full", 100), ("incremental", 50)):
            outcomes["mutation-plan"] = {"result": "success", "outputs": self.planner(mode, "yes")}
            for workers in (4, 8, 16):
                record = {
                    "total": 100, "fresh": fresh, "reused": 100 - fresh, "workers": workers,
                    "detected": 85, "fresh_detected": 85 if mode == "full" else 40,
                }
                outcomes["mutation"] = {"result": "success", "outputs": {"record": self.record(mode, **record)}}
                with self.subTest(mode=mode, workers=workers):
                    self.assertEqual(self.run_gate(gate, event, outcomes, mode, dispatch_shards="16"), 0)
                    self.assertEqual(self.run_gate(gate, event, outcomes, mode, dispatch_shards="8") == 0, workers <= 8)
                    self.assertEqual(self.run_gate(gate, event, outcomes, mode, dispatch_shards="4") == 0, workers == 4)
                    for invalid in ("0", "04", "5", "9", "17", "16; true"):
                        self.assertNotEqual(self.run_gate(gate, event, outcomes, mode, dispatch_shards=invalid), 0)
                    for invalid in ("skipped", "FULL", "incremental; true"):
                        self.assertNotEqual(self.run_gate(gate, event, outcomes, invalid), 0)
                    for invalid in (
                        {"workers": 17}, {"workers": 0}, {"detected": 79, "fresh_detected": 39},
                        {"fresh_detected": 39}, {"attempt": "2"},
                        {"candidate": {"commit": "a" * 40, "tree": "f" * 40}},
                    ):
                        bad = outcomes | {"mutation": {"result": "success", "outputs": {
                            "record": self.record(mode, **(record | invalid)),
                        }}}
                        self.assertNotEqual(self.run_gate(gate, event, bad, mode), 0)
                    if mode == "full":
                        bad = outcomes | {"mutation": {"result": "success", "outputs": {
                            "record": self.record(mode, **(record | {"fresh": 95, "reused": 5})),
                        }}}
                        self.assertNotEqual(self.run_gate(gate, event, bad, mode), 0)

    def test_recovery_gate_matches_verified_worker_counts_to_the_current_attempt(self):
        jobs = ("backend-quality", "backend-tests", "database-tests", "frontend-quality", "frontend-tests",
                "api-contract", "security", "codeql", "build", "e2e", "accessibility", "storage-integration",
                "mutation-plan", "mutation-shards", "mutation", "performance", "dynamic-security")
        outcomes = {job: {"result": "success"} for job in jobs}
        outcomes["backend-tests"]["outputs"] = {
            "database": "passed", "contract": "passed", "mutation_policy": "enabled"}
        for attempt, work, status, planned, recovered, passed in (
            ("2", "yes", "success", "15", 15, True),
            ("2", "yes", "failure", "15", 15, False),
            ("2", "yes", "success", "15", 14, False),
            ("2", "recovered", "skipped", "16", 16, True),
            ("2", "recovered", "skipped", "15", 15, False),
            ("2", "recovered", "skipped", "16", 15, False),
            ("2", "recovered", "success", "16", 16, False),
            ("2", "yes", "success", "16", 16, False),
            ("1", "recovered", "skipped", "16", 16, False),
            ("1", "yes", "success", "1", 1, False),
        ):
            outcomes["backend-quality"]["outputs"] = {
                "record": self.record("fresh", check="backend-quality", attempt=attempt)}
            outcomes["mutation-plan"]["outputs"] = self.planner("full", work, planned, attempt)
            outcomes["mutation-shards"]["result"] = status
            outcomes["mutation"]["outputs"] = {"record": self.record(
                "full", total=100, fresh=100, reused=0, detected=80, fresh_detected=80,
                workers=16, recovered_workers=recovered, attempt=attempt)}
            with self.subTest(attempt=attempt, work=work, status=status, planned=planned, recovered=recovered):
                from quality_gate import evaluate, Rejected
                with patch("quality_gate.verify_retry"), patch.dict(os.environ, GITHUB_REPOSITORY="owner/project"):
                    try:
                        evaluate(outcomes, "workflow_dispatch", "a" * 40, "b" * 40,
                                 "success", "full", 16, "enabled", "68", attempt)
                    except Rejected:
                        self.assertFalse(passed)
                    else:
                        self.assertTrue(passed)

    def test_weekday_schedule_keeps_extended_checks_and_requires_incremental_mode(self):
        gate = Path(__file__).with_name("quality-gate.sh")
        jobs = ("backend-quality", "backend-tests", "database-tests", "frontend-quality", "frontend-tests",
                "api-contract", "security", "codeql", "build", "e2e", "accessibility", "storage-integration",
                "mutation-plan", "mutation-shards", "mutation", "performance", "dynamic-security")
        outcomes = dict.fromkeys(jobs, {"result": "success"})
        outcomes["backend-quality"] = {"result": "success", "outputs": {
            "record": self.record("fresh", check="backend-quality")}}
        outcomes["backend-tests"] = {"result": "success", "outputs": {
            "database": "passed", "contract": "passed", "mutation_policy": "enabled"}}
        outcomes["mutation-plan"] = {"result": "success", "outputs": self.planner("incremental", "no")}
        outcomes["mutation-shards"] = {"result": "skipped"}
        outcomes["mutation"] = {"result": "success", "outputs": {"record": self.record(
            "incremental", total=100, fresh=0, reused=100, detected=85, fresh_detected=0, workers=0)}}
        self.assertEqual(self.run_gate(gate, "schedule", outcomes, schedule_cron="17 2 * * 1-6"), 0)
        self.assertNotEqual(self.run_gate(gate, "schedule", outcomes, schedule_cron="17 2 * * 0"), 0)
        self.assertNotEqual(self.run_gate(gate, "schedule", outcomes, schedule_cron=""), 0)
        for job in ("security", "performance", "dynamic-security"):
            self.assertNotEqual(self.run_gate(gate, "schedule",
                outcomes | {job: {"result": "skipped"}}, schedule_cron="17 2 * * 1-6"), 0)

    @staticmethod
    def run_gate(gate, event, outcomes, dispatch_mode="", policy="enabled", dispatch_shards="", schedule_cron=None, attempt="1"):
        return subprocess.run(
            ["bash", str(gate), event, "a" * 40, "b" * 40],
            env=dict(os.environ, GITHUB_RUN_ID="68", GITHUB_RUN_ATTEMPT=attempt,
                     EXPEDFLOW_MUTATION_POLICY=policy, DISPATCH_MUTATION_MODE=dispatch_mode,
                     DISPATCH_MUTATION_SHARDS=dispatch_shards, NEEDS_RESULTS=json.dumps(outcomes),
                     SCHEDULE_CRON=("17 2 * * 0" if event == "schedule" else "")
                     if schedule_cron is None else schedule_cron),
            capture_output=True, check=False,
        ).returncode
