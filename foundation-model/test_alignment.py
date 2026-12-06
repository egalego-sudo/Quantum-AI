import sys
import unittest
from pathlib import Path

import torch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from alignment import clipped_value_loss, dpo_loss, ppo_policy_loss


class AlignmentObjectiveTests(unittest.TestCase):
    def test_dpo_loss_is_finite_and_differentiable(self):
        chosen = torch.tensor([-0.4, -0.2], requires_grad=True)
        rejected = torch.tensor([-0.8, -0.7], requires_grad=True)
        loss, metrics = dpo_loss(chosen, rejected, torch.tensor([-0.5, -0.5]), torch.tensor([-0.6, -0.6]))
        self.assertTrue(torch.isfinite(loss).item())
        self.assertIn("preference_accuracy", metrics)
        loss.backward()
        self.assertIsNotNone(chosen.grad)

    def test_ppo_policy_loss_and_value_loss_are_finite(self):
        new = torch.tensor([-0.2, -0.5], requires_grad=True)
        old = torch.tensor([-0.3, -0.4])
        advantages = torch.tensor([1.0, -0.5])
        loss, metrics = ppo_policy_loss(new, old, advantages)
        value_loss = clipped_value_loss(torch.tensor([0.3, 0.7]), torch.tensor([0.2, 0.6]), torch.tensor([0.5, 0.8]))
        self.assertTrue(torch.isfinite(loss).item())
        self.assertTrue(torch.isfinite(value_loss).item())
        self.assertIn("clip_fraction", metrics)
        loss.backward()
        self.assertIsNotNone(new.grad)

    def test_rejects_shape_mismatch_and_non_finite_values(self):
        with self.assertRaises(ValueError):
            dpo_loss(torch.tensor([1.0]), torch.tensor([1.0, 2.0]), torch.tensor([1.0]), torch.tensor([1.0]))
        with self.assertRaises(ValueError):
            ppo_policy_loss(torch.tensor([float("nan")]), torch.tensor([0.0]), torch.tensor([1.0]))
        with self.assertRaises(ValueError):
            clipped_value_loss(torch.tensor([1.0]), torch.tensor([1.0]), torch.tensor([1.0]), clip_epsilon=1.0)


if __name__ == "__main__":
    unittest.main()
