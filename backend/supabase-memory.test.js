import test from "node:test";
import assert from "node:assert/strict";
import { createSupabaseMemory } from "./supabase-memory.js";
const URL = "https://quantum-test.supabase.co", SERVICE = "test-only-service-key";
const USER = "5a3f4a1c-21b5-4b2f-9f10-0a4e8a2f0001";
const ROWS = [
 { id:"a", user_id:USER, namespace:"notes", entry_key:"QUANTUM AI project", content:{text:"Android assistant"}, tags:["app"] },
 { id:"b", user_id:USER, namespace:"notes", entry_key:"ideas", content:{text:"QUANTUM AI Android assistant"}, tags:[] }
];
const response=(status,body)=>({ok:status>=200&&status<300,status,json:async()=>body});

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

test("cloud memory remove validates user UUID before making a request", async () => {
 let calls = 0;
 const memory = createSupabaseMemory({url:URL,serviceRoleKey:SERVICE,fetchImpl:async()=>{calls++;return response(200,[]);}});
 await assert.rejects(memory.remove("bad-user-id","22222222-2222-4222-8222-222222222222"),{statusCode:401});
 assert.equal(calls,0);
});

test("cloud memory is unavailable without database credentials",async()=>{
 const memory=createSupabaseMemory();
 assert.equal(memory.configured,false);
 await assert.rejects(memory.search(USER),{statusCode:503});
});


test("cloud memory removal scopes DELETE by validated authenticated user UUID", async () => {
 let captured = "";
 const memory = createSupabaseMemory({
  url: URL, serviceRoleKey: SERVICE,
  fetchImpl: async (url, options) => { captured = url; assert.equal(options.method, "DELETE"); return response(200, [{ id: "22222222-2222-4222-8222-222222222222" }]); }
 });
 const removed = await memory.remove(USER, "22222222-2222-4222-8222-222222222222");
 assert.equal(removed, true);
 const params = new globalThis.URL(captured).searchParams;
 assert.equal(params.get("user_id"), "eq." + USER);
 assert.equal(params.get("id"), "eq.22222222-2222-4222-8222-222222222222");
});


test("cloud memory rejects insecure or non-origin Supabase URLs before network access", async () => {
 let calls = 0;
 for (const url of ["http://quantum-test.supabase.co", "https://quantum-test.supabase.co/path", "https://quantum-test.supabase.co?x=1", "https://user:pass@quantum-test.supabase.co"]) {
  const memory = createSupabaseMemory({ url, serviceRoleKey: "test-only", fetchImpl: async () => { calls++; return response(200, []); } });
  assert.equal(memory.configured, false);
  await assert.rejects(memory.search(USER), { statusCode: 503 });
 }
 assert.equal(calls, 0);
});
