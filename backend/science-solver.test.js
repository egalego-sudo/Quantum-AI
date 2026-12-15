import test from "node:test";
import assert from "node:assert/strict";
import { listScientificSolvers, solveScientificFormula } from "./science-solver.js";

test("scientific solver exposes documented formula metadata and deterministic values", () => {
  assert.ok(listScientificSolvers().length >= 7);
  assert.equal(solveScientificFormula({ formula: "newton_second_law", inputs: { massKg: 2, accelerationMPerS2: 3 } }).value, 6);
  assert.equal(solveScientificFormula({ formula: "kinetic_energy", inputs: { massKg: 2, velocityMPerS: 4 } }).value, 16);
  assert.equal(solveScientificFormula({ formula: "ohms_law", inputs: { currentA: 2, resistanceOhm: 5 } }).value, 10);
  assert.equal(solveScientificFormula({ formula: "ideal_gas", inputs: { amountMol: 1, temperatureK: 273.15, volumeM3: 1 } }).unit, "Pa");
});

test("scientific solver rejects unsupported formulas, extra fields and invalid physical inputs", () => {
  assert.throws(() => solveScientificFormula({ formula: "made_up", inputs: {} }), /Unsupported science formula/);
  assert.throws(() => solveScientificFormula({ formula: "newton_second_law", inputs: { massKg: 2, accelerationMPerS2: 3, command: "run" } }), /unsupported input field/);
  assert.throws(() => solveScientificFormula({ formula: "density", inputs: { massKg: 2, volumeM3: 0 } }), /greater than zero/);
  assert.throws(() => solveScientificFormula({ formula: "newton_second_law", inputs: { massKg: Infinity, accelerationMPerS2: 3 } }), /finite number/);
});
