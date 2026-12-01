import unittest
import numpy as np
from analysis.verification.metrics import scalar_metrics, block_bootstrap_interval

class MetricsTests(unittest.TestCase):
    def test_known_scalar_metrics(self):
        m=scalar_metrics([1,3,4],[2,2,5])
        self.assertEqual(m.sample_count,3)
        self.assertAlmostEqual(m.bias,-1/3)
        self.assertAlmostEqual(m.mae,1)
        self.assertAlmostEqual(m.rmse,(1.0)**0.5)
    def test_missing_and_insufficient_samples(self):
        m=scalar_metrics([1,np.nan],[2,8])
        self.assertEqual(m.sample_count,1)
        self.assertIsNone(m.pearson_r)
    def test_block_interval_is_deterministic(self):
        blocks=[[1,2],[3,4],[5,6]]
        self.assertEqual(block_bootstrap_interval(blocks,replicates=100),block_bootstrap_interval(blocks,replicates=100))
        self.assertIsNone(block_bootstrap_interval([[1,2]],replicates=50))

if __name__=="__main__": unittest.main()
