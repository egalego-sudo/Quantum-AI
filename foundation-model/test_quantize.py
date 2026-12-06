import sys
import tempfile
import unittest
from pathlib import Path

import torch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from core import ModelConfig, QuantumGPT
from quantize import LogitsOnly


class QuantizationTests(unittest.TestCase):
    def test_dynamic_int8_logits_are_finite_and_shape_stable(self):
        torch.manual_seed(3)
        model = QuantumGPT(ModelConfig(block_size=16, n_embd=16, n_head=2, n_layer=1)).eval()
        quantized = torch.ao.quantization.quantize_dynamic(
            model, {torch.nn.Linear}, dtype=torch.qint8, inplace=False
        ).eval()
        wrapper = LogitsOnly(quantized).eval()
        sample = torch.tensor([[1, 4, 5]], dtype=torch.long)
        with torch.inference_mode():
            logits = wrapper(sample)
        self.assertEqual(tuple(logits.shape), (1, 3, 258))
        self.assertTrue(torch.isfinite(logits).all().item())


if __name__ == "__main__":
    unittest.main()
