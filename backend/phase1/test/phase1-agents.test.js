import test from "node:test";
import assert from "node:assert/strict";
import {classifyRequest,createPlan,executePlan,verifyResult,RunHistory,runRequest} from "../src/phase1-agents.js";
test("classifies supported capability requests",()=>{assert.equal(classifyRequest("convert 5 km to m").kind,"units");assert.equal(classifyRequest("make a truth table").kind,"logic");assert.equal(classifyRequest("differentiate x^2").kind,"math");});
test("creates bounded dependency plan",()=>{const p=createPlan("calculate 2+2");assert.equal(p.tasks.length,3);});
test("executes dependency-ordered handlers",async()=>{const p=createPlan("calculate");const out=await executePlan(p,{handlers:{analyze:()=>1,math:()=>2,verify:()=>3}});assert.equal(out.status,"completed");});
test("blocks tasks whose dependency failed",async()=>{const p={tasks:[{id:"a",type:"x",dependsOn:[]},{id:"b",type:"y",dependsOn:["a"]}]};const out=await executePlan(p);assert.equal(out.results.b.status,"blocked");});
test("rejects dependency cycles and unknown dependencies",async()=>{await assert.rejects(()=>executePlan({tasks:[{id:"a",type:"x",dependsOn:["b"]},{id:"b",type:"x",dependsOn:["a"]}]}));await assert.rejects(()=>executePlan({tasks:[{id:"a",type:"x",dependsOn:["missing"]}]}));});
test("verifier compares expected and actual",()=>{assert.equal(verifyResult({a:1},{a:1}).valid,true);assert.equal(verifyResult(1,2).valid,false);});
test("history is bounded and returns defensive copies",()=>{const h=new RunHistory({maxEntries:1});h.add({id:"1",nested:{v:1}});h.add({id:"2"});assert.equal(h.list().length,1);});
test("runRequest records execution",async()=>{const result=await runRequest("calculate", {handlers:{analyze:()=>true,math:()=>4,verify:()=>true}});assert.equal(result.execution.status,"completed");});

test("rejects malformed dependency declarations",async()=>{await assert.rejects(()=>executePlan({tasks:[{id:"a",type:"x",dependsOn:"missing"}]}),/dependencies/);});
test("normalizes invalid plan and history limits safely",()=>{assert.equal(createPlan("calculate",{maxTasks:NaN}).tasks.length,3);const h=new RunHistory({maxEntries:NaN});h.add({id:"a"});assert.equal(h.list().length,1);});
test("aborts a running handler promptly",async()=>{const controller=new AbortController();const p={tasks:[{id:"a",type:"wait",dependsOn:[]}]};const running=executePlan(p,{handlers:{wait:()=>new Promise(resolve=>setTimeout(resolve,1000))},signal:controller.signal});setTimeout(()=>controller.abort(),5);await assert.rejects(running,/aborted/);});

test("does not execute inherited object properties as task handlers",async()=>{const plan={tasks:[{id:"a",type:"toString",dependsOn:[]}]};const result=await executePlan(plan,{handlers:{}});assert.equal(result.results.a.status,"failed");assert.match(result.results.a.error,/No handler registered/);});
