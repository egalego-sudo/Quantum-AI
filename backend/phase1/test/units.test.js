import test from "node:test";
import assert from "node:assert/strict";
import {convert,convertUnits,parseUnitExpression,convertExpression,listUnits} from "../src/units.js";
test("length and mass conversions",()=>{assert.equal(convert(1,"km","m"),1000);assert.equal(convert(1000,"g","kg"),1);});
test("temperature affine conversions",()=>{assert.ok(Math.abs(convert(0,"°C","°F")-32)<1e-9);assert.ok(Math.abs(convert(32,"°F","°C"))<1e-9);});
test("speed conversions",()=>{assert.equal(convert(36,"km/h","m/s"),10);});
test("dimension mismatch and unknown units fail",()=>{assert.throws(()=>convert(1,"m","kg"));assert.throws(()=>convert(1,"unknown","m"));});
test("expression parser and aliases",()=>{assert.deepEqual(parseUnitExpression("12 kilometers"),{value:12,unit:"km"});assert.equal(convertExpression("2 km","m").value,2000);});
test("unit listing can filter dimensions",()=>{assert.ok(listUnits("length").every(x=>x.dimension==="length"));});
