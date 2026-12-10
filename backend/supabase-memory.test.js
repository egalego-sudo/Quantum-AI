import test from "node:test";
import assert from "node:assert/strict";
import { createSupabaseMemory } from "./supabase-memory.js";
const URL = "https://quantum-test.supabase.co", SERVICE = "service-role-secret";
const USER = "5a3f4a1c-21b5-4b2f-9f10-0a4e8a2f0001";
const ROWS = [
 { id:"a", user_id:USER, namespace:"notes", entry_key:"QUANTUM AI project", content:{text:"Android assistant"}, tags:["app"] },
 { id:"b", user_id:USER, namespace:"notes", entry_key:"ideas", content:{text:"QUANTUM AI Android assistant"}, tags:[] }
];
const response=(status,body)=>({ok:status>=200&&status<300,status,json:async()=>body});

test("rejects Supabase Memory URLs containing credentials, paths, queries or fragments", () => {
 for (const url of [
  "https://user:pass@quantum-test.supabase.co",
  "https://quantum-test.supabase.co/other",
  "https://quantum-test.supabase.co?redirect=elsewhere",
  "https://quantum-test.supabase.co#fragment"
 ]) {
  assert.throws(() => createSupabaseMemory({ url, serviceRoleKey: SERVICE }), /origin-only HTTPS URL/);
 }
});

test("cloud memory requires explicit opt-in and sends user ownership to Postgres",async()=>{
 let request;
 const memory=createSupabaseMemory({url:URL,serviceRoleKey:SERVICE,fetchImpl:async(url,options)=>{request={url,options};return response(201,[{id:"entry-1",user_id:USER,entry_key:"project"}]);}});
 await assert.rejects(memory.save(USER,{key:"project",value:"private",consent:false}),{statusCode:403});
 const result=await memory.save(USER,{key:"project",value:"private",namespace:"notes",tags:["one"],consent:true});
 assert.equal(result.user_id,USER);
 assert.equal(request.options.headers.authorization,"Bearer "+SERVICE);
 assert.equal(JSON.parse(request.options.body).user_id,USER);
 assert.match(request.url,/on_conflict=user_id%2Cnamespace%2Centry_key/);
});

test("cloud memory search is user- and namespace-scoped and ranks key matches first",async()=>{
 let requestUrl="";
 const memory=createSupabaseMemory({url:URL,serviceRoleKey:SERVICE,fetchImpl:async url=>{requestUrl=url;return response(200,ROWS);}});
 const results=await memory.search(USER,{namespace:"notes",query:"QUANTUM AI assistant",limit:10});
 assert.equal(results[0].id,"a");
 assert.match(requestUrl,/user_id=eq\.5a3f4a1c/);
 assert.match(requestUrl,/namespace=eq.notes/);
});

test("cloud memory bounds content and result count and rejects malformed delete IDs",async()=>{
 const memory=createSupabaseMemory({url:URL,serviceRoleKey:SERVICE,fetchImpl:async()=>response(200,ROWS)});
 await assert.rejects(memory.save(USER,{key:"huge",value:"x".repeat(33*1024),consent:true}),{statusCode:400});
 assert.equal((await memory.search(USER,{limit:500})).length,2);
 await assert.rejects(memory.remove(USER,"not-an-id"),{statusCode:400});
});

test("rejects malformed and non-HTTPS Supabase endpoints before sending the service-role key", () => {
 assert.throws(() => createSupabaseMemory({ url: "not-a-url", serviceRoleKey: SERVICE }), /valid HTTPS URL/);
 assert.throws(() => createSupabaseMemory({ url: "http://localhost:54321", serviceRoleKey: SERVICE }), /HTTPS/);
});

test("cloud memory is unavailable without database credentials",async()=>{
 const memory=createSupabaseMemory();
 assert.equal(memory.configured,false);
 await assert.rejects(memory.search(USER),{statusCode:503});
});
