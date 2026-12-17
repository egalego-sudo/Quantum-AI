const definitions=[
["m","length",1],["km","length",1000],["cm","length",0.01],["mm","length",0.001],["mi","length",1609.344],["ft","length",0.3048],["in","length",0.0254],
["kg","mass",1],["g","mass",0.001],["mg","mass",0.000001],["lb","mass",0.45359237],
["s","time",1],["sec","time",1],["min","time",60],["h","time",3600],["hr","time",3600],["day","time",86400],
["m3","volume",1],["L","volume",0.001],["l","volume",0.001],["mL","volume",0.000001],["ml","volume",0.000001],
["m/s","speed",1],["km/h","speed",1/3.6],["mph","speed",0.44704],
["K","temperature",1,0],["C","temperature",1,273.15],["°C","temperature",1,273.15],["F","temperature",5/9,255.3722222222222],["°F","temperature",5/9,255.3722222222222]
];
const units=new Map(definitions.map(([symbol,dimension,factor,offset=0])=>[symbol,{symbol,dimension,factor,offset}]));
const aliases=new Map([["meter","m"],["meters","m"],["metre","m"],["kilometer","km"],["kilometers","km"],["centimeter","cm"],["mile","mi"],["miles","mi"],["foot","ft"],["feet","ft"],["inch","in"],["inches","in"],["kilogram","kg"],["kilograms","kg"],["gram","g"],["grams","g"],["pound","lb"],["pounds","lb"],["second","s"],["seconds","s"],["minute","min"],["minutes","min"],["hour","h"],["hours","h"],["liter","L"],["litre","L"],["celsius","°C"],["fahrenheit","°F"],["kelvin","K"]]);
function resolveUnit(value){const key=String(value).trim();const canonical=aliases.get(key.toLowerCase())||key;const unit=units.get(canonical);if(!unit)throw new RangeError("Unsupported unit: "+key);return unit;}
export function convert(value,from,to){const n=Number(value);if(!Number.isFinite(n))throw new TypeError("Value must be finite");const a=resolveUnit(from),b=resolveUnit(to);if(a.dimension!==b.dimension)throw new RangeError("Incompatible dimensions: "+a.dimension+" and "+b.dimension);const base=n*a.factor+a.offset;const result=(base-b.offset)/b.factor;if(!Number.isFinite(result))throw new RangeError("Conversion is outside numeric range");return result;}
export function convertUnits(value,from,to){return convert(value,from,to);}
export function parseUnitExpression(input){if(typeof input!=="string")throw new TypeError("Unit expression must be text");const m=/^\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*([^\s]+)\s*$/.exec(input);if(!m)throw new SyntaxError("Expected a value followed by a unit, e.g. 12 km");return {value:Number(m[1]),unit:resolveUnit(m[2]).symbol};}
export function convertExpression(input,to){const parsed=parseUnitExpression(input);return {value:convert(parsed.value,parsed.unit,to),unit:resolveUnit(to).symbol};}
export function listUnits(dimension){return definitions.filter(x=>!dimension||x[1]===dimension).map(([symbol,dim])=>({symbol,dimension:dim}));}
