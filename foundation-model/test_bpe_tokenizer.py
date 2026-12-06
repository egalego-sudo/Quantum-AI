import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bpe_tokenizer import BytePairTokenizer


class BytePairTokenizerTests(unittest.TestCase):
    def test_round_trip_hindi_english_and_emoji(self):
        tokenizer = BytePairTokenizer.train(
            ["नमस्ते Quantum AI 🚀", "नमस्ते Quantum AI 🚀"],
            vocab_size=300,
        )
        value = "नमस्ते Quantum AI 🚀"
        self.assertEqual(tokenizer.decode(tokenizer.encode(value)), value)

    def test_training_is_deterministic(self):
        corpus = ["abababab", "abababab", "क्वांटम AI", "क्वांटम AI"]
        first = BytePairTokenizer.train(corpus, vocab_size=280)
        second = BytePairTokenizer.train(corpus, vocab_size=280)
        self.assertEqual(first.merges, second.merges)

    def test_special_tokens_and_empty_text(self):
        tokenizer = BytePairTokenizer()
        self.assertEqual(tokenizer.encode("", add_bos=True, add_eos=True), [1, 2])
        self.assertEqual(tokenizer.decode([0, 1, 2]), "")

    def test_save_load_round_trip(self):
        tokenizer = BytePairTokenizer.train(["repeat repeat", "repeat repeat"], vocab_size=280)
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "tokenizer.json"
            tokenizer.save(path)
            restored = BytePairTokenizer.load(path)
            self.assertEqual(restored.merges, tokenizer.merges)
            self.assertEqual(restored.decode(restored.encode("repeat 🚀")), "repeat 🚀")

    def test_rejects_invalid_vocab_and_corpus(self):
        with self.assertRaises(ValueError):
            BytePairTokenizer.train(["abc"], vocab_size=258)
        with self.assertRaises(ValueError):
            BytePairTokenizer.train(["", ""], vocab_size=260)

    def test_rejects_corrupt_merge_and_token_id(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "bad.json"
            path.write_text(
                '{"format":"quantum-bpe-v1","merges":[[999,3]],"vocab_size":260}',
                encoding="utf-8",
            )
            with self.assertRaises(ValueError):
                BytePairTokenizer.load(path)
        with self.assertRaises(ValueError):
            BytePairTokenizer().decode([999])


if __name__ == "__main__":
    unittest.main()
