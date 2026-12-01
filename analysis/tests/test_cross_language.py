import json
from pathlib import Path
import subprocess
import unittest

ROOT=Path(__file__).resolve().parents[2]
class RevisionGoldenTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        subprocess.run(["cargo","build","-p","wavetrace-data"],cwd=ROOT,check=True,env=__import__('os').environ)

    def test_rust_and_polars_revision_rows_agree(self):
        site,model,target,variable="ambalangoda","ecmwf_wam","2026-10-20","wave_height_max_m"
        output=subprocess.check_output([str(ROOT/"target/debug/wavetrace-data"),"history","--site",site,"--model",model,"--target",target,"--variable",variable],cwd=ROOT,text=True)
        rust=json.loads(output)
        processed=json.loads((ROOT/"data/processed/revisions.json").read_text())
        expected=[r for r in processed if r["site_id"]==site and r["model_id"]==model and r["target_date_local"]==target and r["variable"]==variable]
        self.assertGreater(len(expected),0)
        self.assertEqual(len(rust["revisions"]),len(expected))
        for got,want in zip(rust["revisions"],expected):
            self.assertEqual(got["previous_snapshot"],want["previous_snapshot"])
            self.assertEqual(got["current_snapshot"],want["current_snapshot"])
            self.assertAlmostEqual(got["signed_revision"],want["signed_revision"],places=12)
            self.assertEqual(got["snapshot_gap_days"],want["snapshot_gap_days"])

    def test_rust_cutoff_excludes_later_snapshots(self):
        output=subprocess.check_output([str(ROOT/"target/debug/wavetrace-data"),"history","--site","ambalangoda","--model","ecmwf_wam","--target","2026-10-20","--variable","wave_height_max_m","--as-of","2026-10-15"],cwd=ROOT,text=True)
        result=json.loads(output)
        self.assertGreater(len(result["history"]),0)
        self.assertTrue(all(x["snapshot_date"]<="2026-10-15" for x in result["history"]))

if __name__=="__main__": unittest.main()
