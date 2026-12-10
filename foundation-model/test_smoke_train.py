import unittest

from smoke_train import run_smoke_training


class SyntheticTrainingSmokeTests(unittest.TestCase):
    def test_tiny_training_updates_weights_and_round_trips_checkpoint(self):
        result = run_smoke_training(steps=2, seed=42)
        self.assertEqual(result["status"], "SYNTHETIC_SMOKE_PASS")
        self.assertEqual(result["checkpoint_round_trip"], "pass")
        self.assertFalse(result["real_corpus_training"])
        self.assertEqual(result["dataset_usage"], "not_permitted")
        self.assertGreaterEqual(result["train_loss_first"], 0.0)
        self.assertGreaterEqual(result["validation_loss"], 0.0)

    def test_smoke_step_limit_is_bounded(self):
        with self.assertRaises(ValueError):
            run_smoke_training(steps=0)
        with self.assertRaises(ValueError):
            run_smoke_training(steps=21)


if __name__ == "__main__":
    unittest.main()
