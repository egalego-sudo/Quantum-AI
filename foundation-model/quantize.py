"""Export a validated checkpoint as a CPU dynamic-INT8 TorchScript model."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import torch
from torch import nn
from torch.ao.quantization import quantize_dynamic

from core import load_checkpoint


class LogitsOnly(nn.Module):
    def __init__(self, model: nn.Module) -> None:
        super().__init__()
        self.model = model

    def forward(self, input_ids: torch.Tensor) -> torch.Tensor:
        logits, _ = self.model(input_ids)
        return logits


def export_int8(checkpoint: Path, output: Path) -> dict:
    if checkpoint.resolve() == output.resolve():
        raise ValueError("output must not overwrite the source checkpoint")
    if output.suffix.lower() not in {".pt", ".ts", ".torchscript"}:
        raise ValueError("output must use a TorchScript .pt, .ts or .torchscript suffix")
    model, training_metadata = load_checkpoint(checkpoint, map_location="cpu")
    model.eval()
    quantized = quantize_dynamic(model, {nn.Linear}, dtype=torch.qint8, inplace=False).eval()
    wrapper = LogitsOnly(quantized).eval()
    sample_length = min(8, model.config.block_size)
    sample = torch.zeros((1, sample_length), dtype=torch.long)
    with torch.inference_mode():
        expected = wrapper(sample)
        if not torch.isfinite(expected).all():
            raise ValueError("quantized model produced non-finite logits")
        traced = torch.jit.trace(wrapper, sample, strict=True)
        traced_logits = traced(sample)
        if traced_logits.shape != expected.shape or not torch.isfinite(traced_logits).all():
            raise ValueError("TorchScript export failed output validation")

    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(output.suffix + ".tmp")
    torch.jit.save(traced, str(temporary))
    temporary.replace(output)
    digest = hashlib.sha256(checkpoint.read_bytes()).hexdigest()
    metadata = {
        "format": "quantum-ai-dynamic-int8-torchscript-v1",
        "source_checkpoint": checkpoint.name,
        "source_checkpoint_sha256": digest,
        "model_config": model.config_dict(),
        "parameter_count": model.parameter_count(),
        "quantization": "dynamic-qint8-linear-cpu",
        "sample_input_shape": list(sample.shape),
        "output_shape": list(traced_logits.shape),
        "training_metadata": training_metadata.get("training", {}),
        "warning": "Benchmark target-device latency and task quality; quantization does not guarantee speedup.",
    }
    sidecar = output.with_suffix(output.suffix + ".json")
    sidecar.write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return metadata


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checkpoint", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    report = export_int8(Path(args.checkpoint), Path(args.output))
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
