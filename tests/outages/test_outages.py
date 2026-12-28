"""Validate the paired outage records against the repository's bounded schema."""
from datetime import date
import json
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[2]
OUTAGES = ROOT / "outages"


class OutageTests(unittest.TestCase):
    def test_schema_and_paired_records(self):
        schema = json.loads((OUTAGES / "schema.json").read_text())
        self.assertEqual(schema["$schema"], "https://json-schema.org/draft-07/schema#")
        required = {"id", "date", "component", "rootCause", "resolution", "references"}
        self.assertEqual(set(schema["required"]), required)
        self.assertEqual(set(schema["properties"]), required | {"longForm", "dateRanges"})
        records = sorted(p for p in OUTAGES.glob("*.json") if p.name != "schema.json")
        docs = sorted(p for p in OUTAGES.glob("*.md") if p.name != "README.md")
        self.assertTrue(records)
        self.assertEqual({p.stem for p in records}, {p.stem for p in docs})
        for path in records:
            with self.subTest(record=path.name):
                data = json.loads(path.read_text())
                self.assertTrue(required <= set(data) <= set(schema["properties"]))
                for key in required - {"references"} | {"longForm"}:
                    self.assertIsInstance(data[key], str)
                    self.assertTrue(data[key].strip())
                self.assertEqual(data["id"], path.stem)
                self.assertEqual(date.fromisoformat(data["date"]).isoformat(), data["date"])
                self.assertRegex(path.stem, rf"^{data['date']}-[a-z0-9]+(?:-[a-z0-9]+)*$")
                self.assertTrue(re.fullmatch(schema["properties"]["longForm"]["pattern"], data["longForm"]))
                companion = path.with_suffix(".md")
                self.assertEqual(data["longForm"], companion.relative_to(ROOT).as_posix())
                self.assertTrue(companion.is_file())
                self.assertIsInstance(data["references"], list)
                self.assertTrue(data["references"])
                for ref in data["references"]:
                    self.assertIsInstance(ref, str)
                    if ref.startswith("https://"):
                        self.assertTrue(ref.startswith("https://github.com/"))
                    else:
                        self.assertTrue((ROOT / ref).is_file())
                        self.assertTrue((ROOT / ref).resolve().is_relative_to(ROOT))
                if "dateRanges" in data:
                    self.assertIsInstance(data["dateRanges"], list)
                    for period in data["dateRanges"]:
                        self.assertEqual(set(period), {"start", "end"})
                        self.assertLessEqual(date.fromisoformat(period["start"]), date.fromisoformat(period["end"]))


if __name__ == "__main__":
    unittest.main()
