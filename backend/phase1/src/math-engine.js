const abs = (n) => n < 0n ? -n : n;
function gcd(a, b) { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a || 1n; }

export class Fraction {
  constructor(numerator, denominator = 1n) {
    let n = toBigInt(numerator), d = toBigInt(denominator);
    if (d === 0n) throw new RangeError("Division by zero");
    if (d < 0n) { n = -n; d = -d; }
    const g = gcd(n, d);
    this.n = n / g; this.d = d / g;
    Object.freeze(this);
  }
  add(v) { const b = Fraction.from(v); return new Fraction(this.n*b.d+b.n*this.d,this.d*b.d); }
  sub(v) { const b = Fraction.from(v); return new Fraction(this.n*b.d-b.n*this.d,this.d*b.d); }
  mul(v) { const b = Fraction.from(v); return new Fraction(this.n*b.n,this.d*b.d); }
  div(v) { const b = Fraction.from(v); if (b.n===0n) throw new RangeError("Division by zero"); return new Fraction(this.n*b.d,this.d*b.n); }
  neg() { return new Fraction(-this.n,this.d); }
  abs() { return new Fraction(abs(this.n),this.d); }
  pow(k) { if (!Number.isInteger(k) || Math.abs(k)>10000) throw new RangeError("Exponent must be an integer in [-10000, 10000]"); if(k<0 && this.n===0n) throw new RangeError("Division by zero"); return k<0 ? new Fraction(this.d**BigInt(-k),this.n**BigInt(-k)) : new Fraction(this.n**BigInt(k),this.d**BigInt(k)); }
  equals(v) { const b=Fraction.from(v); return this.n===b.n && this.d===b.d; }
  toNumber() { return Number(this.n)/Number(this.d); }
  toString() { return this.d===1n ? String(this.n) : String(this.n)+"/"+String(this.d); }
  toJSON() { return this.toString(); }
  static from(v) { return v instanceof Fraction ? v : new Fraction(v); }
  static parse(value) {
    const s=String(value).trim();
    if (/^[+-]?\d+\/[+-]?\d+$/.test(s)) { const [n,d]=s.split("/"); return new Fraction(BigInt(n),BigInt(d)); }
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s)) throw new SyntaxError("Invalid number: "+s);
    const [mant,expText]=s.toLowerCase().split("e"); const exp=Number(expText||0);
    const negative=mant.startsWith("-"); const clean=mant.replace(/^[+-]/,""); const [whole,frac=""]=clean.split(".");
    let n=BigInt((whole||"0")+frac); if(negative)n=-n;
    let scale=frac.length-exp;
    if(Math.abs(scale)>10000) throw new RangeError("Decimal scale is too large");
    return scale>=0 ? new Fraction(n,10n**BigInt(scale)) : new Fraction(n*10n**BigInt(-scale));
  }
}
function toBigInt(v) {
  if (typeof v==="bigint") return v;
  if (typeof v==="number" && Number.isSafeInteger(v)) return BigInt(v);
  if (typeof v==="string" && /^[+-]?\d+$/.test(v.trim())) return BigInt(v.trim());
  throw new TypeError("Fraction integer parts must be BigInt, safe integers, or integer strings");
}

function tokenize(source) {
  if(typeof source!=="string" || !source.trim()) throw new SyntaxError("Expression is empty");
  const out=[]; let i=0;
  while(i<source.length) {
    const rest=source.slice(i); const ws=/^\s+/.exec(rest); if(ws){i+=ws[0].length;continue;}
    const num=/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i.exec(rest);
    if(num){out.push({type:"number",value:num[0]});i+=num[0].length;continue;}
    const id=/^[A-Za-z_][A-Za-z_0-9]*/.exec(rest);
    if(id){out.push({type:"id",value:id[0]});i+=id[0].length;continue;}
    if("+-*/^()".includes(source[i])){out.push({type:source[i],value:source[i]});i++;continue;}
    throw new SyntaxError("Unexpected character at position "+i);
  }
  return out;
}
const PRECEDENCE={"+":1,"-":1,"*":2,"/":2,"implicit":2,"^":3};
export function parseMath(source) {
  const tokens=tokenize(source); let pos=0;
  const peek=()=>tokens[pos];
  function primary(){
    const t=tokens[pos++];
    if(!t) throw new SyntaxError("Expected a value");
    if(t.type==="number") return {type:"number",value:Fraction.parse(t.value)};
    if(t.type==="id") return {type:"variable",name:t.value};
    if(t.type==="+"||t.type==="-") return {type:"unary",op:t.type,arg:expression(3)};
    if(t.type==="("){const node=expression(0);if(peek()?.type!==")")throw new SyntaxError("Missing closing parenthesis");pos++;return node;}
    throw new SyntaxError("Unexpected token "+t.value);
  }
  function expression(min){
    let left=primary();
    while(pos<tokens.length){
      let t=peek(), op=t.type;
      const starts=t.type==="number"||t.type==="id"||t.type==="(";
      if(starts) op="implicit";
      const prec=PRECEDENCE[op]; if(prec===undefined||prec<min)break;
      if(op!=="implicit")pos++;
      const right=expression(prec+(op==="^"?0:1));
      left={type:"binary",op,left,right};
    }
    return left;
  }
  const ast=expression(0); if(pos!==tokens.length)throw new SyntaxError("Unexpected token "+tokens[pos].value); return ast;
}
function applyBinary(op,a,b){switch(op){case "+":return a.add(b);case "-":return a.sub(b);case "*":case "implicit":return a.mul(b);case "/":return a.div(b);case "^":if(b.d!==1n)throw new RangeError("Fractional exponents are not supported for exact arithmetic");if(b.n>BigInt(Number.MAX_SAFE_INTEGER)||b.n<BigInt(Number.MIN_SAFE_INTEGER))throw new RangeError("Exponent is outside the safe integer range");return a.pow(Number(b.n));default:throw new Error("Unknown operator");}}
export function evaluateMath(source, variables={}) {
  const ast=typeof source==="string"?parseMath(source):source;
  function visit(n){
    if(n.type==="number")return n.value;
    if(n.type==="variable"){if(!Object.hasOwn(variables,n.name))throw new ReferenceError("Unknown variable: "+n.name);const v=variables[n.name];if(v===undefined)throw new ReferenceError("Unknown variable: "+n.name);return v instanceof Fraction?v:Fraction.parse(v);}
    if(n.type==="unary"){const v=visit(n.arg);return n.op==="-"?v.neg():v;}
    return applyBinary(n.op,visit(n.left),visit(n.right));
  }
  return visit(ast);
}
function simplify(n){
  if(n.type==="number")return {type:"number",value:n.value};
  if(n.type==="variable")return {type:"variable",name:n.name};
  if(n.type==="unary"){
    const arg=simplify(n.arg);
    if(n.op==="+")return arg;
    if(arg.type==="number")return {type:"number",value:arg.value.neg()};
    if(arg.type==="unary"&&arg.op==="-")return arg.arg;
    return {type:"unary",op:n.op,arg};
  }
  if(n.type==="binary"){
    const left=simplify(n.left),right=simplify(n.right),op=n.op;
    if(left.type==="number"&&right.type==="number")return {type:"number",value:applyBinary(op,left.value,right.value)};
    const isZero=x=>x.type==="number"&&x.value.n===0n;
    const isOne=x=>x.type==="number"&&x.value.n===x.value.d;
    if(op==="+"){if(isZero(left))return right;if(isZero(right))return left;}
    if(op==="-"){if(isZero(right))return left;if(isZero(left))return {type:"unary",op:"-",arg:right};}
    if(op==="*"||op==="implicit"){if(isZero(left)||isZero(right))return {type:"number",value:new Fraction(0n)};if(isOne(left))return right;if(isOne(right))return left;}
    if(op==="/"){if(isZero(left))return {type:"number",value:new Fraction(0n)};if(isOne(right))return left;}
    if(op==="^"){if(isZero(right))return {type:"number",value:new Fraction(1n)};if(isOne(right))return left;}
    return {type:"binary",op,left,right};
  }
  throw new TypeError("Invalid expression node");
}
export function differentiateMath(source, variable="x") {
  const ast=typeof source==="string"?parseMath(source):source;
  function d(n){
    if(n.type==="number")return {type:"number",value:new Fraction(0n)};
    if(n.type==="variable")return {type:"number",value:new Fraction(n.name===variable?1n:0n)};
    if(n.type==="unary")return {type:"unary",op:n.op,arg:d(n.arg)};
    const a=n.left,b=n.right,da=d(a),db=d(b);
    if(n.op==="+"||n.op==="-")return {type:"binary",op:n.op,left:da,right:db};
    if(n.op==="*"||n.op==="implicit")return {type:"binary",op:"+",left:{type:"binary",op:"*",left:da,right:b},right:{type:"binary",op:"*",left:a,right:db}};
    if(n.op==="/")return {type:"binary",op:"/",left:{type:"binary",op:"-",left:{type:"binary",op:"*",left:da,right:b},right:{type:"binary",op:"*",left:a,right:db}},right:{type:"binary",op:"^",left:b,right:{type:"number",value:new Fraction(2n)}}};
    if(n.op==="^" && b.type==="number" && b.value.d===1n){const k=b.value;return {type:"binary",op:"*",left:{type:"number",value:k},right:{type:"binary",op:"*",left:{type:"binary",op:"^",left:a,right:{type:"number",value:k.sub(1n)}},right:da}};}
    throw new Error("Differentiation supports constants, variables, +, -, *, / and constant integer powers");
  }
  return simplify(d(ast));
}
export function formatMath(node) {
  if(typeof node==="string")node=parseMath(node);
  if(node.type==="number")return node.value.toString();
  if(node.type==="variable")return node.name;
  if(node.type==="unary")return node.op+"("+formatMath(node.arg)+")";
  const op=node.op==="implicit"?"*":node.op;
  return "("+formatMath(node.left)+" "+op+" "+formatMath(node.right)+")";
}
export const calculate = evaluateMath;
