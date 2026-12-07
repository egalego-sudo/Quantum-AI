# Synthetic training smoke test

Run from the repository root:

```sh
python foundation-model/smoke_train.py --steps 3
python -m unittest discover -s foundation-model -p 'test_smoke_train.py' -v
```

This creates a tiny randomly initialized decoder-only Transformer, trains it for at
most 20 steps on a short project-authored synthetic Hindi/English fixture, checks
finite train/validation loss and that weights changed, saves a temporary checkpoint,
then reloads it through the restricted checkpoint loader. The temporary checkpoint
is deleted automatically.

**This is not real corpus training, pretraining, fine-tuning, or a trained assistant.**
The fixture is explicitly labelled `usage=not_permitted` and
`review_status=not_a_real_dataset`; it never enters the production manifest.
The smoke test deliberately does not call or weaken the manifest approval gate in
`train.py`. Real training remains blocked until an exact source artifact is reviewed,
approved for training, hashed and added to the production manifest by an authorized
maintainer.
