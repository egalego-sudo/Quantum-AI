function tokenize(input) {
  if(typeof input!=="string"||!input.trim())throw new SyntaxError("Logic expression is empty");
  const s=input.replace(/<->|↔/g," iff ").replace(/->|→/g," implies ").replace(/[¬!~]/g," not ").replace(/[∧&]/g," and ").replace(/[∨|]/g," or ").replace(/\^/g," xor ");
  const tokens=s.match(/\b(?:iff|implies|xor|and|or|not|true|false)\b|[A-Za-z_][A-Za-z_0-9]*|[()]/gi);
  if(!tokens)throw new SyntaxError("Invalid logic expression");
  const compact=s.replace(/\s+/g,"").toLowerCase();
  if(tokens.join("").toLowerCase()!==compact)throw new SyntaxError("Invalid token in logic expression");
  return tokens.map(x=>x.toLowerCase());
}
const precedence={iff:1,implies:2,or:3,xor:4,and:5,not:6};
export function parseLogic(input){
 const t=tokenize(input);let p=0;const peek=()=>t[p];
 function primary(){const x=t[p++];if(!x)throw new SyntaxError("Expected proposition");if(x==="not")return {type:"not",arg:expression(6)};if(x==="("){const n=expression(0);if(peek()!==")")throw new SyntaxError("Missing )");p++;return n;}if(x==="true"||x==="false")return {type:"constant",value:x==="true"};if(/^[a-z_][a-z_0-9]*$/i.test(x))return {type:"variable",name:x};throw new SyntaxError("Unexpected token "+x);}
 function expression(min){let left=primary();while(p<t.length){const op=peek();const pr=precedence[op];if(pr===undefined||pr<min)break;p++;const right=expression(pr+(op==="implies"||op==="iff"?0:1));left={type:"binary",op,left,right};}return left;}
 const ast=expression(0);if(p!==t.length)throw new SyntaxError("Unexpected token "+peek());return ast;
}
export function evaluateLogic(expression, assignment={}){
 const ast=typeof expression==="string"?parseLogic(expression):expression;
 function run(n){if(n.type==="constant")return n.value;if(n.type==="variable"){if(!Object.hasOwn(assignment,n.name))throw new ReferenceError("Missing truth value for "+n.name);if(typeof assignment[n.name]!=="boolean")throw new TypeError("Truth values must be boolean");return assignment[n.name];}if(n.type==="not")return !run(n.arg);const a=run(n.left),b=run(n.right);switch(n.op){case"and":return a&&b;case"or":return a||b;case"xor":return a!==b;case"implies":return !a||b;case"iff":return a===b;default:throw new Error("Unknown logic operator");}}
 return run(ast);
}
export function variablesIn(expression){const ast=typeof expression==="string"?parseLogic(expression):expression;const set=new Set();(function walk(n){if(n.type==="variable")set.add(n.name);if(n.arg)walk(n.arg);if(n.left){walk(n.left);walk(n.right);}})(ast);return [...set].sort();}
export function truthTable(expression){
 const vars=variablesIn(expression);if(vars.length>16)throw new RangeError("Truth table is limited to 16 variables");
 const rows=Array.from({length:2**vars.length},(_,i)=>{const assignment={};vars.forEach((v,j)=>assignment[v]=Boolean(i&(1<<(vars.length-j-1))));return { ...assignment,result:evaluateLogic(expression,assignment)};});
 return {variables:vars,rows};
}
export function analyzeLogic(expression){const {variables,rows}=truthTable(expression);const values=rows.map(r=>r.result);return {variables,rows,tautology:values.every(Boolean),contradiction:values.every(v=>!v),satisfiable:values.some(Boolean)};}
export function equivalent(a,b){const vars=[...new Set([...variablesIn(a),...variablesIn(b)])].sort();if(vars.length>16)throw new RangeError("Equivalence check is limited to 16 variables");return Array.from({length:2**vars.length},(_,i)=>{const env={};vars.forEach((v,j)=>env[v]=Boolean(i&(1<<(vars.length-j-1))));return evaluateLogic(a,env)===evaluateLogic(b,env);}).every(Boolean);}
export function entails(premises,conclusion){const list=Array.isArray(premises)?premises:[premises];const vars=[...new Set([...list.flatMap(variablesIn),...variablesIn(conclusion)])].sort();if(vars.length>16)throw new RangeError("Entailment check is limited to 16 variables");for(let i=0;i<2**vars.length;i++){const env={};vars.forEach((v,j)=>env[v]=Boolean(i&(1<<(vars.length-j-1))));if(list.every(x=>evaluateLogic(x,env))&&!evaluateLogic(conclusion,env))return false;}return true;}
