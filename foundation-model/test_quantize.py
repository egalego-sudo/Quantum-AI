import sys
import tempfile
import unittest
from pathlib import Path

import torch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from core import ModelConfig, QuantumGPT
from quantize import LogitsOnly, export_int8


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


    def test_export_writes_loadable_torchscript_and_provenance(self):
        import json
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            model = QuantumGPT(ModelConfig(block_size=16, n_embd=16, n_head=2, n_layer=1))
            checkpoint = root / "source.pt"
            output = root / "model-int8.ts"
            torch.save({
                "format": "quantum-gpt-research-v1",
                "tokenizer": "utf8-byte-v1",
                "config": model.config_dict(),
                "state_dict": model.state_dict(),
                "training": {"steps": 1},
            }, checkpoint)
            report = export_int8(checkpoint, output)
            loaded = torch.jit.load(str(output), map_location="cpu")
            with torch.inference_mode():
                logits = loaded(torch.tensor([[1, 2, 3]], dtype=torch.long))
            self.assertEqual(tuple(logits.shape), (1, 3, 258))
            self.assertEqual(report["quantization"], "dynamic-qint8-linear-cpu")
            sidecar = output.with_suffix(".ts.json")
            self.assertTrue(sidecar.exists())
            metadata = json.loads(sidecar.read_text())
            self.assertEqual(metadata["source_checkpoint_sha256"], report["source_checkpoint_sha256"])

if __name__ == "__main__":
    unittest.main()
