import test from "node:test";
import assert from "node:assert/strict";
import {Fraction,parseMath,evaluateMath,differentiateMath,formatMath} from "../src/math-engine.js";
test("Fraction normalizes signs and gcd",()=>{assert.equal(new Fraction(2n,-4n).toString(),"-1/2");});
test("Fraction exact arithmetic",()=>{assert.equal(new Fraction(1n,3n).add(new Fraction(1n,6n)).toString(),"1/2");assert.equal(new Fraction(3n,4n).mul(2n).toString(),"3/2");});
test("Fraction rejects zero denominator and division by zero",()=>{assert.throws(()=>new Fraction(1n,0n));assert.throws(()=>new Fraction(1n).div(0n));});
test("decimal parsing is exact",()=>{assert.equal(Fraction.parse("0.125").toString(),"1/8");});
test("parser evaluates precedence and parentheses",()=>{assert.equal(evaluateMath("2+3*4").toString(),"14");assert.equal(evaluateMath("(2+3)*4").toString(),"20");});
test("implicit multiplication and variables",()=>{assert.equal(evaluateMath("2x+1",{x:3}).toString(),"7");});
test("integer powers and unary operators",()=>{assert.equal(evaluateMath("-2^2").toString(),"-4");assert.equal(evaluateMath("2^3").toString(),"8");});
test("rejects unknown variable and malformed expression",()=>{assert.throws(()=>evaluateMath("x+1"));assert.throws(()=>parseMath("1+"));});
test("symbolic derivative of polynomial",()=>{assert.equal(formatMath(differentiateMath("x^3","x")),"(3 * (x ^ 2))");});

test("unary minus follows exponent precedence and negative exponents work",()=>{assert.equal(evaluateMath("-(2^2)").toString(),"-4");assert.equal(evaluateMath("2^-2").toString(),"1/4");});
test("symbolic derivatives simplify identity factors",()=>{assert.equal(formatMath(differentiateMath("x^3")),"(3 * (x ^ 2))");assert.equal(formatMath(differentiateMath("x*x")),"(x + x)");assert.equal(formatMath(differentiateMath("7")),"0");});
test("exact power rejects unsafe exponent values",()=>{assert.throws(()=>evaluateMath("2^9007199254740992"),/safe integer/);});

test("inherited object properties are not accepted as math variables",()=>{assert.throws(()=>evaluateMath("constructor"),/Unknown variable/);assert.throws(()=>evaluateMath("toString"),/Unknown variable/);});

test("symbolic simplification preserves division-by-zero domains",()=>{const derivative=formatMath(differentiateMath("0/x"));assert.throws(()=>evaluateMath(derivative,{x:0}),/Division by zero/);});
