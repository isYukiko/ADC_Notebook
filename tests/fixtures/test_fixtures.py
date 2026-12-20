import csv
import difflib
import json
import math
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FIXTURES_DIR = ROOT / "src" / "fixtures"


def load_json(rel_path: str) -> dict:
    with (FIXTURES_DIR / rel_path).open("r", encoding="utf-8") as f:
        return json.load(f)


def evaluate_pvt_case(case: dict) -> tuple[float | None, str]:
    """Reference evaluator for PRD-20 PVT margin & status rules."""
    lower = case["lowerLimit"]
    upper = case["upperLimit"]
    limit_unit = case["limitUnit"]
    val = case["resultValue"]
    val_unit = case["resultUnit"]

    if val is None:
        return None, "未检查"
    if isinstance(val, str):
        try:
            num = float(val)
        except ValueError:
            return None, "ERROR"
    else:
        num = float(val)

    if not math.isfinite(num):
        return None, "ERROR"
    if val_unit != limit_unit:
        return None, "ERROR"
    if lower is not None and upper is not None and lower > upper:
        return None, "ERROR"
    if lower is None and upper is None:
        return None, "ERROR"

    margins = []
    if lower is not None:
        margins.append(num - float(lower))
    if upper is not None:
        margins.append(float(upper) - num)
    margin = min(margins)
    status = "PASS" if margin >= 0 else "FAIL"
    return margin, status


class PvtBoundaryTests(unittest.TestCase):
    def test_negative_margin_below_display_precision(self):
        case = dict(lowerLimit=1, upperLimit=None, resultValue=0.9999999999,
                    limitUnit="V", resultUnit="V")
        margin, status = evaluate_pvt_case(case)
        self.assertLess(margin, 0)
        self.assertEqual(status, "FAIL")


def summarize_pvt_counts(counts: dict, priority_order: list[str]) -> str:
    """Reference aggregator for PRD-20 summary priority."""
    active_total = sum(counts.get(k, 0) for k in priority_order)
    if active_total == 0:
        return "暂无验证项"
    for key in priority_order:
        if counts.get(key, 0) > 0:
            return key
    return "暂无验证项"


class TestFixturesIntegrity(unittest.TestCase):
    def test_index_and_referenced_files_exist(self) -> None:
        index = load_json("index.json")
        self.assertTrue(index["syntheticOnly"])
        self.assertEqual(index["issueId"], "ADC-004")
        self.assertEqual(index["project"]["name"], "ADC_A")
        self.assertTrue((FIXTURES_DIR / index["project"]["file"]).is_file())
        self.assertTrue((FIXTURES_DIR / index["retestGuide"]).is_file())

        expected_prd_ids = {"03", "08", "20", "26", "27", "28"}
        self.assertEqual(set(index["scenarios"].keys()), expected_prd_ids)

        for prd_id, entry in index["scenarios"].items():
            for rel in entry["files"]:
                path = FIXTURES_DIR / rel
                self.assertTrue(path.is_file(), f"Missing fixture for PRD {prd_id}: {rel}")

    def test_project_adc_a_contract_structure(self) -> None:
        data = load_json("project_adc_a.json")
        self.assertTrue(data["syntheticOnly"])
        proj = data["project"]
        self.assertEqual(proj["name"], "ADC_A")
        doc_names = [d["name"] for d in proj["documents"]]
        self.assertIn("presim", doc_names)
        self.assertIn("postsim", doc_names)

        presim = next(d for d in proj["documents"] if d["name"] == "presim")
        sec01 = presim["sections"][0]
        self.assertEqual(sec01["id"], "sec-01")
        self.assertEqual(
            sec01["titleNodes"],
            [
                {"kind": "text", "text": "INT1 增益 "},
                {"kind": "math", "tex": "A_0", "display": False},
                {"kind": "text", "text": " 与带宽 "},
                {"kind": "math", "tex": "f_u", "display": False},
            ],
        )

    def test_prd_03_same_name_scripts_and_diff(self) -> None:
        data = load_json("scenarios/prd_03_scripts_and_files/expected.json")
        scripts = data["sameNameScripts"]
        self.assertEqual(len(scripts), 2)
        self.assertEqual({s["fileName"] for s in scripts}, {"calc_settling.py"})
        self.assertNotEqual(scripts[0]["parentDir"], scripts[1]["parentDir"])
        self.assertNotEqual(scripts[0]["versionId"], scripts[1]["versionId"])

        p1 = FIXTURES_DIR / scripts[0]["relativePath"]
        p2 = FIXTURES_DIR / scripts[1]["relativePath"]
        lines1 = p1.read_text(encoding="utf-8").splitlines()
        lines2 = p2.read_text(encoding="utf-8").splitlines()
        diff = list(difflib.unified_diff(lines1, lines2, lineterm=""))
        for expected_line in data["expectedDiffLines"]:
            self.assertIn(expected_line, diff)

        r06 = data["records"]["r06_h021"]
        self.assertIn("conclusion", r06["expectedClearedFields"])
        self.assertIn("verifiedStatus", r06["expectedClearedFields"])
        self.assertEqual(r06["expectedPreservedOldRecord"]["r05_h017_scriptVersionId"], "ver-001")

    def test_prd_08_offline_windows_expectations(self) -> None:
        data = load_json("scenarios/prd_08_offline_windows.json")
        self.assertEqual(data["environment"]["network"], "disconnected")
        self.assertEqual(data["environment"]["externalFontRequests"], 0)
        self.assertEqual(data["environment"]["telemetryEvents"], 0)
        self.assertFalse(data["largeSimulationDirectory"]["expected"]["recursiveScan"])
        self.assertFalse(data["nonExecutableScript"]["expected"]["autoExecute"])
        self.assertEqual(data["nonExecutableScript"]["expected"]["previewMaxLines"], 200)
        self.assertEqual(data["nonExecutableScript"]["expected"]["previewMaxBytes"], 1048576)
        self.assertFalse(data["isolatedLinuxRecord"]["expected"]["connectionAttempted"])

    def test_prd_20_pvt_evaluation_and_summary(self) -> None:
        data = load_json("scenarios/prd_20_pvt_expected.json")
        for case in data["cases"]:
            margin, status = evaluate_pvt_case(case)
            self.assertEqual(status, case["expectedStatus"], f"Failed status for {case['id']}")
            self.assertAlmostEqual(margin, case["expectedMargin"], msg= f"Failed margin for {case['id']}")

        priority = data["summaryPriorityOrder"]
        for agg in data["aggregationCases"]:
            summary = summarize_pvt_counts(agg["counts"], priority)
            self.assertEqual(summary, agg["expectedSummaryStatus"], f"Failed agg {agg['id']}")
            if agg.get("mustNotBePass"):
                self.assertNotEqual(summary, "PASS")

    def test_prd_26_excel_tsv_parsing_and_math(self) -> None:
        data = load_json("scenarios/prd_26_math_and_excel.json")
        self.assertEqual(len(data["mathSamples"]), 4)
        self.assertGreaterEqual(len(data["mathErrorCases"]), 3)

        tsv_path = FIXTURES_DIR / data["excelPaste"]["tsvFile"]
        with tsv_path.open("r", encoding="utf-8", newline="") as f:
            rows = [[cell.replace("\r\n", "\n") for cell in row] for row in csv.reader(f, delimiter="\t", quotechar='"')]
        self.assertEqual(rows, data["excelPaste"]["expectedRows"])

    def test_prd_27_28_inline_hosts_and_guards(self) -> None:
        data = load_json("scenarios/prd_27_28_inline_math_and_lifecycle.json")
        host_fields = {h["field"] for h in data["inlineHosts"]}
        self.assertEqual(host_fields, {"title", "body", "conclusion"})
        levels = {h["level"] for h in data["inlineHosts"] if "level" in h}
        self.assertEqual(levels, {1, 2, 3})
        for h in data["inlineHosts"]:
            self.assertFalse(h["expectedParagraphSplit"])

        guard_ids = {g["id"] for g in data["nonParseGuards"]}
        self.assertIn("guard-block-math-in-title", guard_ids)
        self.assertIn("guard-unclosed-dollar", guard_ids)
        self.assertIn("guard-escaped-dollar", guard_ids)
        self.assertIn("guard-code-block", guard_ids)
        self.assertIn("guard-path", guard_ids)

    def test_retest_guide_covers_required_sections(self) -> None:
        guide = (FIXTURES_DIR / "retest_baseline.md").read_text(encoding="utf-8")
        for keyword in ["截图基线", "中文输入", "断网基线", "只读基线", "磁盘写失败基线"]:
            self.assertIn(keyword, guide)
        for prd_id in ["03", "08", "20", "26", "27", "28"]:
            self.assertIn(f"| {prd_id} |", guide)


if __name__ == "__main__":
    unittest.main()
