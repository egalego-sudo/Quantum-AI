import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluatePropositionalLogic,
  solveLinearEquation,
  solveMathExpression,
  solveQuadraticEquation,
  verifyPropositionalArgument
} from "./math-logic-engine.js";

test("arithmetic parser evaluates precedence, parentheses, constants and unary signs", () => {
  assert.equal(solveMathExpression("2 + 3 * (4 - 1)").value, 11);
  assert.equal(solveMathExpression("-2^2").value, -4);
  assert.ok(Math.abs(solveMathExpression("pi * 2").value - Math.PI * 2) < 1e-12);
});

test("arithmetic parser rejects code injection, unknown functions and division by zero", () => {
  assert.throws(() => solveMathExpression("process.exit()"), /Unsupported math identifier/);
  assert.throws(() => solveMathExpression("2 / (3 - 3)"), /Division by zero/);
  assert.throws(() => solveMathExpression("2 ** 100000"), /Exponent magnitude/);
});

test("linear equation solver returns a reproducible numeric solution", () => {
  const result = solveLinearEquation("2*x + 3 = 11");
  assert.equal(result.status, "solved");
  assert.equal(result.value, 4);
  assert.equal(solveLinearEquation("x + 2 = x + 2").status, "identity");
  assert.equal(solveLinearEquation("x + 2 = x + 3").status, "no_solution");
});

test("linear equation solver rejects non-linear and malformed equations", () => {
  assert.throws(() => solveLinearEquation("x*x = 4"), /Non-linear/);
  assert.throws(() => solveLinearEquation("x = 1 = 2"), /exactly one/);
  assert.throws(() => solveLinearEquation("x / (x + 1) = 2"), /Division by an expression/);
});

test("truth-table solver classifies tautologies, contradictions and contingencies", () => {
  assert.equal(evaluatePropositionalLogic("P -> P").classification, "tautology");
  assert.equal(evaluatePropositionalLogic("P & !P").classification, "contradiction");
  assert.equal(evaluatePropositionalLogic("P | Q").classification, "contingency");
});

test("truth-table solver applies standard precedence and implication semantics", () => {
  const result = evaluatePropositionalLogic("P | Q & !R");
  assert.equal(result.truthTable.length, 8);
  assert.equal(evaluatePropositionalLogic("(P & Q) -> P").tautology, true);
  assert.equal(evaluatePropositionalLogic("P -> Q").tautology, false);
});

test("argument verifier returns a counterexample for an invalid argument", () => {
  const valid = verifyPropositionalArgument({ premises: ["P -> Q", "P"], conclusion: "Q" });
  assert.equal(valid.valid, true);
  const invalid = verifyPropositionalArgument({ premises: ["P -> Q"], conclusion: "P" });
  assert.equal(invalid.valid, false);
  assert.deepEqual(invalid.counterexample, { P: false, Q: false });
});

test("logic parser enforces input, token and variable limits", () => {
  assert.throws(() => evaluatePropositionalLogic("P Q"), /Unexpected token/);
  assert.throws(() => evaluatePropositionalLogic("A & B & C & D & E & F & G & H & I"), /8 distinct variables/);
  assert.throws(() => evaluatePropositionalLogic("P &"), /ended unexpectedly|Expected/);
});

test("quadratic solver handles two real, repeated and complex roots", () => {
  const two = solveQuadraticEquation({ a: 1, b: -3, c: 2 });
  assert.equal(two.status, "two_real_roots");
  assert.deepEqual(two.roots, [1, 2]);
  const repeated = solveQuadraticEquation({ a: 1, b: -2, c: 1 });
  assert.equal(repeated.status, "repeated_real_root");
  assert.deepEqual(repeated.roots, [1]);
  const complex = solveQuadraticEquation({ a: 1, b: 0, c: 1 });
  assert.equal(complex.status, "complex_roots");
  assert.equal(complex.roots[0].real, 0);
  assert.equal(complex.roots[0].imaginary, 1);
});

test("quadratic solver falls back to linear and rejects unsafe coefficients", () => {
  assert.equal(solveQuadraticEquation({ a: 0, b: 2, c: -8 }).value, 4);
  assert.equal(solveQuadraticEquation({ a: 0, b: 0, c: 1 }).status, "no_solution");
  assert.throws(() => solveQuadraticEquation({ a: 1, b: 2, c: NaN }), /finite numbers/);
});
