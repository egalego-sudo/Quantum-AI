import test from "node:test";
import assert from "node:assert/strict";
import {parseLogic,evaluateLogic,truthTable,analyzeLogic,equivalent,entails} from "../src/logic.js";
test("parses ASCII and Unicode operators",()=>{assert.equal(evaluateLogic("p ∧ ¬q",{p:true,q:false}),true);assert.equal(evaluateLogic("p -> q",{p:false,q:false}),true);});
test("operator precedence",()=>{assert.equal(evaluateLogic("p or q and r",{p:false,q:true,r:false}),false);});
test("truth table and analysis",()=>{const t=truthTable("p or not p");assert.equal(t.rows.length,2);assert.equal(analyzeLogic("p or not p").tautology,true);});
test("contradiction and satisfiability",()=>{assert.equal(analyzeLogic("p and not p").contradiction,true);assert.equal(analyzeLogic("p and q").satisfiable,true);});
test("equivalence and entailment",()=>{assert.equal(equivalent("p -> q","not p or q"),true);assert.equal(entails(["p","p -> q"],"q"),true);assert.equal(entails(["p"],"q"),false);});
test("requires assignments and rejects malformed expressions",()=>{assert.throws(()=>evaluateLogic("p"));assert.throws(()=>parseLogic("p and"));});

test("inherited object properties are not accepted as truth assignments",()=>{assert.throws(()=>evaluateLogic("constructor",{}),/Missing truth value/);assert.throws(()=>evaluateLogic("toString",{}),/Missing truth value/);assert.throws(()=>evaluateLogic("hasOwnProperty",{}),/Missing truth value/);});

test("parses boolean constants and preserves identifiers beginning with operator words",()=>{assert.equal(evaluateLogic("true"),true);assert.equal(evaluateLogic("false"),false);assert.equal(evaluateLogic("notable",{notable:true}),true);assert.equal(evaluateLogic("android",{android:false}),false);assert.equal(evaluateLogic("trueValue",{truevalue:true}),true);});
