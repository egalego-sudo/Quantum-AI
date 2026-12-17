const MAX_TASKS=40,MAX_ATTEMPTS=3,MAX_TIMEOUT_MS=30000;
export function classifyRequest(request){
 if(typeof request!=="string"||!request.trim())throw new TypeError("Request must be non-empty text");
 const s=request.toLowerCase();
 const kind=/\b(convert|unit|kilometer|celsius|fahrenheit)\b/.test(s)?"units":/\b(logic|truth table|tautology|entails|proposition)\b/.test(s)?"logic":/\b(derivative|differentiate|fraction|calculate|solve|math|equation)\b/.test(s)?"math":"general";
 return {kind,confidence:kind==="general"?0.5:0.9,request:request.trim()};
}
export function createPlan(request,{maxTasks=MAX_TASKS}={}){
 const classified=typeof request==="string"?classifyRequest(request):request;
 const requested=Number(maxTasks);const limit=Number.isFinite(requested)?Math.max(1,Math.min(MAX_TASKS,Math.floor(requested))):MAX_TASKS;
 const steps=[{id:"understand",type:"analyze",description:"Normalize and classify the request",dependsOn:[]},{id:"execute",type:classified.kind,description:"Execute the "+classified.kind+" capability",dependsOn:["understand"]},{id:"verify",type:"verify",description:"Independently verify the result",dependsOn:["execute"]}];
 return {goal:classified.request,kind:classified.kind,tasks:steps.slice(0,limit)};
}
export class RunHistory{
 #entries=[];#limit;
 constructor({maxEntries=200}={}){const requested=Number(maxEntries);this.#limit=Number.isFinite(requested)?Math.max(1,Math.min(10000,Math.floor(requested))):200;}
 add(entry){const safe=structuredClone(entry);this.#entries.push(safe);if(this.#entries.length>this.#limit)this.#entries.splice(0,this.#entries.length-this.#limit);return structuredClone(safe);}
 list(){return structuredClone(this.#entries);}
 get(id){const item=this.#entries.find(x=>x.id===id);return item?structuredClone(item):null;}
}
function validatePlan(plan){
 if(!plan||!Array.isArray(plan.tasks)||plan.tasks.length>MAX_TASKS)throw new TypeError("Invalid plan or task limit exceeded");
 const ids=new Set();for(const task of plan.tasks){if(!task||typeof task.id!=="string"||!task.id||ids.has(task.id))throw new TypeError("Task IDs must be unique non-empty strings");ids.add(task.id);}
 for(const task of plan.tasks){if(task.dependsOn!==undefined&&!Array.isArray(task.dependsOn))throw new TypeError("Task dependencies must be an array");for(const dep of task.dependsOn||[]){if(typeof dep!=="string"||!ids.has(dep))throw new TypeError("Unknown dependency: "+dep);}}
 const visiting=new Set(),done=new Set(),byId=new Map(plan.tasks.map(t=>[t.id,t]));
 function visit(id){if(visiting.has(id))throw new TypeError("Dependency cycle detected");if(done.has(id))return;visiting.add(id);for(const dep of byId.get(id).dependsOn||[])visit(dep);visiting.delete(id);done.add(id);}
 for(const id of ids)visit(id);
}
async function withTimeout(promise,ms,signal){
 let timer,abortHandler;
 const races=[promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("Task timed out")),ms);})];
 if(signal){races.push(new Promise((_,reject)=>{abortHandler=()=>reject(new Error("Execution aborted"));signal.addEventListener("abort",abortHandler,{once:true});}));}
 try{return await Promise.race(races);}finally{clearTimeout(timer);if(signal&&abortHandler)signal.removeEventListener("abort",abortHandler);}
}
export async function executePlan(plan,{handlers={},retries=0,timeoutMs=10000,signal}={}){
 validatePlan(plan);const results=new Map();const retryValue=Number(retries),timeoutValue=Number(timeoutMs);const maxRetries=Number.isFinite(retryValue)?Math.max(0,Math.min(MAX_ATTEMPTS-1,Math.floor(retryValue))):0;const safeTimeout=Number.isFinite(timeoutValue)?Math.max(1,Math.min(MAX_TIMEOUT_MS,timeoutValue)):10000;
 for(const task of plan.tasks){
  if(signal?.aborted)throw new Error("Execution aborted");
  const failedDep=(task.dependsOn||[]).find(id=>results.get(id)?.status!=="completed");
  if(failedDep){results.set(task.id,{status:"blocked",error:"Dependency failed: "+failedDep});continue;}
  const handler=handlers && Object.hasOwn(handlers,task.type) ? handlers[task.type] : undefined;if(typeof handler!=="function"){results.set(task.id,{status:"failed",error:"No handler registered for "+task.type});continue;}
  let result,error;
  for(let attempt=0;attempt<=maxRetries;attempt++){try{result=await withTimeout(Promise.resolve().then(()=>handler({task,plan,results:Object.fromEntries(results),signal})),safeTimeout,signal);error=null;break;}catch(e){if(signal?.aborted)throw new Error("Execution aborted");error=e;if(attempt===maxRetries)break;}}
  results.set(task.id,error?{status:"failed",error:String(error.message||error)}:{status:"completed",result});
 }
 return {status:[...results.values()].every(x=>x.status==="completed")?"completed":"partial",results:Object.fromEntries(results)};
}
export function verifyResult(expected,actual){const equal=JSON.stringify(expected)===JSON.stringify(actual);return {valid:equal,expected,actual,reason:equal?"Exact structural match":"Result differs from expected value"};}
export async function runRequest(request,{handlers={},history=new RunHistory(),...options}={}){
 const classification=classifyRequest(request),plan=createPlan(classification),execution=await executePlan(plan,{handlers,...options});
 const record={id:"phase1-"+Date.now()+"-"+Math.random().toString(36).slice(2,8),request:classification.request,classification,plan,execution,createdAt:new Date().toISOString()};
 history.add(record);return {...record,history};
}
