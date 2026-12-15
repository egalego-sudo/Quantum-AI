const MAX_MATH_CHARS = 512;
const MAX_LOGIC_CHARS = 1_000;
const MAX_TOKENS = 256;
const MAX_LOGIC_VARIABLES = 8;

function fail(message) {
  const error = new TypeError(message);
  error.statusCode = 400;
  throw error;
}

function tokenizeMath(source, allowVariable) {
  const text = String(source ?? "").replace(/[−]/g, "-").replace(/[×]/g, "*").replace(/[÷]/g, "/").replace(/\*\*/g, "^").trim();
  if (!text || text.length > MAX_MATH_CHARS) fail("Math expression is empty or exceeds 512 characters.");
  const tokens = [];
  let index = 0;
  while (index < text.length) {
    if (/\s/.test(text[index])) { index++; continue; }
    const rest = text.slice(index);
    const number = rest.match(/^(?:(?:\d+\.?\d*)|(?:\.\d+))(?:e[+-]?\d+)?/i);
    if (number) {
      const value = Number(number[0]);
      if (!Number.isFinite(value)) fail("Math expression contains a non-finite number.");
      tokens.push({ type: "number", value });
      index += number[0].length;
    } else {
      const identifier = rest.match(/^[a-z_][a-z0-9_]*/i);
      if (identifier) {
        const name = identifier[0].toLowerCase();
        if (name !== "pi" && name !== "e" && !(allowVariable && name === "x")) {
          fail("Unsupported math identifier: " + name);
        }
        tokens.push({ type: "identifier", value: name });
        index += identifier[0].length;
      } else if ("+-*/^()".includes(text[index])) {
        tokens.push({ type: text[index], value: text[index] });
        index++;
      } else {
        fail("Unsupported character in math expression: " + text[index]);
      }
    }
    if (tokens.length > MAX_TOKENS) fail("Math expression contains too many tokens.");
  }
  return tokens;
}

function parseMath(source, allowVariable = false) {
  const tokens = tokenizeMath(source, allowVariable);
  let cursor = 0;
  const peek = () => tokens[cursor];
  const take = type => {
    if (peek()?.type !== type) fail("Expected " + type + " in math expression.");
    return tokens[cursor++];
  };
  const constant = value => ({ a: 0, b: value });
  const checked = value => {
    if (!Number.isFinite(value)) fail("Math result is outside the supported numeric range.");
    return value;
  };
  function add(left, right, sign = 1) {
    return { a: checked(left.a + sign * right.a), b: checked(left.b + sign * right.b) };
  }
  function multiply(left, right) {
    if (left.a !== 0 && right.a !== 0) fail("Non-linear multiplication is not supported by the linear equation solver.");
    return {
      a: checked(left.a * right.b + right.a * left.b),
      b: checked(left.b * right.b)
    };
  }
  function divide(left, right) {
    if (right.a !== 0) fail("Division by an expression containing x is not supported.");
    if (right.b === 0) fail("Division by zero is not allowed.");
    return { a: checked(left.a / right.b), b: checked(left.b / right.b) };
  }
  function power(left, right) {
    if (right.a !== 0) fail("A variable exponent is not supported.");
    if (left.a !== 0) {
      if (right.b === 1) return left;
      fail("Non-linear powers of x are not supported by the linear equation solver.");
    }
    if (Math.abs(right.b) > 1_000) fail("Exponent magnitude exceeds the supported limit.");
    return constant(checked(left.b ** right.b));
  }
  function primary() {
    const token = peek();
    if (!token) fail("Math expression ended unexpectedly.");
    if (token.type === "number") { cursor++; return constant(token.value); }
    if (token.type === "identifier") {
      cursor++;
      if (token.value === "pi") return constant(Math.PI);
      if (token.value === "e") return constant(Math.E);
      return { a: 1, b: 0 };
    }
    if (token.type === "(") {
      cursor++;
      const value = expression();
      take(")");
      return value;
    }
    fail("Expected a number, x, or parenthesized expression.");
  }
  function unary() {
    if (peek()?.type === "+") { cursor++; return unary(); }
    if (peek()?.type === "-") {
      cursor++;
      const value = unary();
      return { a: checked(-value.a), b: checked(-value.b) };
    }
    return exponent();
  }
  function exponent() {
    const left = primary();
    if (peek()?.type === "^") {
      cursor++;
      return power(left, unary());
    }
    return left;
  }
  function term() {
    let value = unary();
    while (peek()?.type === "*" || peek()?.type === "/") {
      const operator = tokens[cursor++].type;
      const right = unary();
      value = operator === "*" ? multiply(value, right) : divide(value, right);
    }
    return value;
  }
  function expression() {
    let value = term();
    while (peek()?.type === "+" || peek()?.type === "-") {
      const operator = tokens[cursor++].type;
      value = add(value, term(), operator === "+" ? 1 : -1);
    }
    return value;
  }
  const result = expression();
  if (cursor !== tokens.length) fail("Unexpected token in math expression.");
  return result;
}

function formatNumber(value) {
  if (Object.is(value, -0)) return "0";
  return Number(value.toPrecision(12)).toString();
}

/** Safely evaluates arithmetic without eval, Function, or third-party packages. */
export function solveMathExpression(expression) {
  const result = parseMath(expression, false);
  return {
    kind: "arithmetic",
    expression: String(expression).trim(),
    value: result.b,
    formatted: formatNumber(result.b),
    numericRepresentation: "IEEE-754 double precision",
    verification: "Parsed with a bounded arithmetic grammar; no code execution."
  };
}

/** Solves one-variable linear equations of the form left = right. */
export function solveLinearEquation(equation) {
  const source = String(equation ?? "").trim();
  if (!source || source.length > MAX_MATH_CHARS) fail("Equation is empty or exceeds 512 characters.");
  const matches = [...source.matchAll(/=/g)];
  if (matches.length !== 1) fail("A linear equation must contain exactly one equals sign.");
  const split = matches[0].index;
  const left = parseMath(source.slice(0, split), true);
  const right = parseMath(source.slice(split + 1), true);
  const difference = { a: left.a - right.a, b: left.b - right.b };
  if (!Number.isFinite(difference.a) || !Number.isFinite(difference.b)) fail("Equation coefficients are outside the supported range.");
  if (difference.a === 0 && difference.b === 0) {
    return { kind: "linear_equation", equation: source, status: "identity", solution: "all real numbers", verification: "Both sides reduce to the same expression." };
  }
  if (difference.a === 0) {
    return { kind: "linear_equation", equation: source, status: "no_solution", solution: null, verification: "The variable terms cancel but the constants do not." };
  }
  const value = -difference.b / difference.a;
  if (!Number.isFinite(value)) fail("Equation solution is outside the supported numeric range.");
  return {
    kind: "linear_equation",
    equation: source,
    status: "solved",
    variable: "x",
    value,
    formatted: "x = " + formatNumber(value),
    verification: "Reduced both sides to a*x + b and solved the resulting linear equation."
  };
}

function tokenizeLogic(source) {
  const text = String(source ?? "").trim();
  if (!text || text.length > MAX_LOGIC_CHARS) fail("Logic expression is empty or exceeds 1,000 characters.");
  const tokens = [];
  let index = 0;
  const operators = ["<->", "<=>", "->", "=>", "&&", "||", "↔", "→", "¬", "∧", "∨", "!", "~", "&", "|", "(", ")"];
  while (index < text.length) {
    if (/\s/.test(text[index])) { index++; continue; }
    const rest = text.slice(index);
    const operator = operators.find(item => rest.startsWith(item));
    if (operator) {
      const normalized = ["<->", "<=>", "↔"].includes(operator) ? "iff"
        : ["->", "=>", "→"].includes(operator) ? "implies"
        : ["&&", "&", "∧"].includes(operator) ? "and"
        : ["||", "|", "∨"].includes(operator) ? "or"
        : ["!", "~", "¬"].includes(operator) ? "not" : operator;
      tokens.push({ type: normalized });
      index += operator.length;
    } else {
      const identifier = rest.match(/^[A-Za-z_][A-Za-z0-9_]*/);
      if (!identifier) fail("Unsupported logic token near: " + rest.slice(0, 12));
      const name = identifier[0];
      const lower = name.toLowerCase();
      tokens.push({ type: lower === "true" ? "true" : lower === "false" ? "false" : "variable", value: name });
      index += name.length;
    }
    if (tokens.length > MAX_TOKENS) fail("Logic expression contains too many tokens.");
  }
  return tokens;
}

function parseLogic(source) {
  const tokens = tokenizeLogic(source);
  let cursor = 0;
  const peek = () => tokens[cursor];
  const take = type => {
    if (peek()?.type !== type) fail("Expected " + type + " in logic expression.");
    return tokens[cursor++];
  };
  function primary() {
    const token = peek();
    if (!token) fail("Logic expression ended unexpectedly.");
    if (token.type === "variable" || token.type === "true" || token.type === "false") {
      cursor++;
      return token.type === "variable" ? { type: "variable", name: token.value }
        : { type: "constant", value: token.type === "true" };
    }
    if (token.type === "(") {
      cursor++;
      const node = iff();
      take(")");
      return node;
    }
    fail("Expected a proposition or parenthesized logic expression.");
  }
  function unary() {
    if (peek()?.type === "not") { cursor++; return { type: "not", value: unary() }; }
    return primary();
  }
  function conjunction() {
    let node = unary();
    while (peek()?.type === "and") { cursor++; node = { type: "and", left: node, right: unary() }; }
    return node;
  }
  function disjunction() {
    let node = conjunction();
    while (peek()?.type === "or") { cursor++; node = { type: "or", left: node, right: conjunction() }; }
    return node;
  }
  function implication() {
    const left = disjunction();
    if (peek()?.type === "implies") { cursor++; return { type: "implies", left, right: implication() }; }
    return left;
  }
  function iff() {
    let node = implication();
    while (peek()?.type === "iff") { cursor++; node = { type: "iff", left: node, right: implication() }; }
    return node;
  }
  const ast = iff();
  if (cursor !== tokens.length) fail("Unexpected token in logic expression.");
  return ast;
}

function collectVariables(node, output = new Set()) {
  if (node.type === "variable") output.add(node.name);
  if (node.value && typeof node.value === "object") collectVariables(node.value, output);
  if (node.left) collectVariables(node.left, output);
  if (node.right) collectVariables(node.right, output);
  return output;
}

function evaluateLogic(node, assignment) {
  switch (node.type) {
    case "constant": return node.value;
    case "variable": return Boolean(assignment[node.name]);
    case "not": return !evaluateLogic(node.value, assignment);
    case "and": return evaluateLogic(node.left, assignment) && evaluateLogic(node.right, assignment);
    case "or": return evaluateLogic(node.left, assignment) || evaluateLogic(node.right, assignment);
    case "implies": return !evaluateLogic(node.left, assignment) || evaluateLogic(node.right, assignment);
    case "iff": return evaluateLogic(node.left, assignment) === evaluateLogic(node.right, assignment);
    default: fail("Unsupported internal logic node.");
  }
}

function buildTruthTable(ast, variables) {
  const names = [...variables].sort();
  if (names.length > MAX_LOGIC_VARIABLES) fail("Logic expression exceeds the limit of 8 distinct variables.");
  const rows = [];
  const count = 2 ** names.length;
  for (let mask = 0; mask < count; mask++) {
    const assignment = {};
    names.forEach((name, index) => { assignment[name] = Boolean(mask & (1 << (names.length - index - 1))); });
    rows.push({ assignment, value: evaluateLogic(ast, assignment) });
  }
  return { names, rows };
}

/** Evaluates a bounded propositional expression using a complete truth table. */
export function evaluatePropositionalLogic(expression) {
  const ast = parseLogic(expression);
  const table = buildTruthTable(ast, collectVariables(ast));
  const trueRows = table.rows.filter(row => row.value).length;
  const classification = trueRows === table.rows.length ? "tautology"
    : trueRows === 0 ? "contradiction" : "contingency";
  return {
    kind: "propositional_logic",
    expression: String(expression).trim(),
    variables: table.names,
    truthTable: table.rows,
    classification,
    satisfiable: trueRows > 0,
    tautology: classification === "tautology"
  };
}

/** Checks argument validity by searching for a row with true premises and a false conclusion. */
export function verifyPropositionalArgument({ premises, conclusion } = {}) {
  if (!Array.isArray(premises) || premises.length > 8 || premises.some(item => typeof item !== "string" || !item.trim())) {
    fail("Argument premises must be an array of at most 8 non-empty expressions.");
  }
  if (typeof conclusion !== "string" || !conclusion.trim()) fail("Argument conclusion is required.");
  const premiseAsts = premises.map(parseLogic);
  const conclusionAst = parseLogic(conclusion);
  const variables = new Set();
  premiseAsts.forEach(ast => collectVariables(ast, variables));
  collectVariables(conclusionAst, variables);
  const names = [...variables].sort();
  if (names.length > MAX_LOGIC_VARIABLES) fail("Argument exceeds the limit of 8 distinct variables.");
  const rows = [];
  const count = 2 ** names.length;
  for (let mask = 0; mask < count; mask++) {
    const assignment = {};
    names.forEach((name, index) => { assignment[name] = Boolean(mask & (1 << (names.length - index - 1))); });
    const premiseValues = premiseAsts.map(ast => evaluateLogic(ast, assignment));
    const conclusionValue = evaluateLogic(conclusionAst, assignment);
    rows.push({ assignment, premises: premiseValues, conclusion: conclusionValue, counterexample: premiseValues.every(Boolean) && !conclusionValue });
  }
  const counterexample = rows.find(row => row.counterexample) || null;
  return {
    kind: "propositional_argument",
    premises: [...premises],
    conclusion,
    valid: counterexample === null,
    classification: counterexample ? "invalid" : "valid",
    counterexample: counterexample ? counterexample.assignment : null,
    truthTable: rows
  };
}

/** Solves ax² + bx + c = 0 with stable, bounded numeric handling. */
export function solveQuadraticEquation({ a, b, c } = {}) {
  const coefficients = [a, b, c].map(Number);
  if (coefficients.some(value => !Number.isFinite(value) || Math.abs(value) > 1e100)) {
    fail("Quadratic coefficients must be finite numbers within the supported range.");
  }
  const [qa, qb, qc] = coefficients;
  if (qa === 0) {
    const linear = solveLinearEquation(qb + "*x + (" + qc + ") = 0");
    return { ...linear, kind: "polynomial_equation", degree: linear.status === "solved" ? 1 : 0 };
  }
  const discriminant = qb * qb - 4 * qa * qc;
  if (!Number.isFinite(discriminant)) fail("Quadratic discriminant is outside the supported numeric range.");
  const denominator = 2 * qa;
  if (discriminant < 0) {
    const rawReal = -qb / denominator;
    const real = Object.is(rawReal, -0) ? 0 : rawReal;
    const imaginary = Math.sqrt(-discriminant) / Math.abs(denominator);
    return {
      kind: "quadratic_equation", degree: 2, status: "complex_roots",
      discriminant, roots: [
        { real, imaginary }, { real, imaginary: -imaginary }
      ],
      formatted: "x = " + formatNumber(real) + " ± " + formatNumber(imaginary) + "i",
      verification: "Roots are computed from the quadratic formula; complex conjugate pair."
    };
  }
  const root = Math.sqrt(discriminant);
  // The q-form avoids catastrophic cancellation for one root.
  const q = -0.5 * (qb + (qb >= 0 ? root : -root));
  const roots = discriminant === 0 ? [-qb / denominator]
    : q === 0 ? [(-qb - root) / denominator, (-qb + root) / denominator]
    : [q / qa, qc / q];
  const ordered = roots.map(value => {
    if (!Number.isFinite(value)) fail("Quadratic root is outside the supported numeric range.");
    return Object.is(value, -0) ? 0 : value;
  }).sort((left, right) => left - right);
  return {
    kind: "quadratic_equation", degree: 2,
    status: discriminant === 0 ? "repeated_real_root" : "two_real_roots",
    discriminant, roots: ordered,
    formatted: "x = " + ordered.map(formatNumber).join(", "),
    verification: "Roots are computed using a numerically stable quadratic formula."
  };
}
