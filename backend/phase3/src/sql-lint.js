function maskSql(source) {
  let output = "";
  const errors = [];
  let i = 0;
  let parens = 0;
  while (i < source.length) {
    const c = source[i];
    const next = source[i + 1];

    if (c === "-" && next === "-") {
      while (i < source.length && source[i] !== "\n") { output += " "; i++; }
      continue;
    }
    if (c === "/" && next === "*") {
      i += 2;
      let depth = 1;
      while (i < source.length && depth > 0) {
        if (source[i] === "/" && source[i + 1] === "*") { depth++; i += 2; }
        else if (source[i] === "*" && source[i + 1] === "/") { depth--; i += 2; }
        else { output += source[i] === "\n" ? "\n" : " "; i++; }
      }
      if (depth > 0) errors.push("Unterminated block comment.");
      continue;
    }

    if (c === "'") {
      output += " ";
      i++;
      let closed = false;
      while (i < source.length) {
        if (source[i] === "'" && source[i + 1] === "'") { output += "  "; i += 2; continue; }
        if (source[i] === "'") { i++; closed = true; break; }
        output += source[i] === "\n" ? "\n" : " ";
        i++;
      }
      if (!closed) errors.push("Unterminated string literal.");
      continue;
    }

    if (c === '"') {
      output += " ";
      i++;
      let closed = false;
      while (i < source.length) {
        if (source[i] === '"' && source[i + 1] === '"') { output += "  "; i += 2; continue; }
        if (source[i] === '"') { i++; closed = true; break; }
        output += source[i] === "\n" ? "\n" : " ";
        i++;
      }
      if (!closed) errors.push("Unterminated quoted identifier.");
      continue;
    }

    if (c === "$") {
      const tag = /^\$[A-Za-z_0-9]*\$/.exec(source.slice(i))?.[0];
      if (tag) {
        const end = source.indexOf(tag, i + tag.length);
        if (end < 0) {
          errors.push("Unterminated dollar-quoted block.");
          output += " ";
          break;
        }
        const block = source.slice(i, end + tag.length);
        output += block.replace(/[^\n]/g, " ");
        i = end + tag.length;
        continue;
      }
    }

    if (c === "(") parens++;
    if (c === ")") {
      parens--;
      if (parens < 0) errors.push("Closing parenthesis has no matching opening parenthesis.");
    }
    output += c;
    i++;
  }
  if (parens > 0) errors.push("Unclosed parenthesis.");
  return { masked: output, errors };
}

export function lintSql(sql) {
  if (typeof sql !== "string" || !sql.trim()) {
    return { ok: false, errors: ["SQL must be non-empty text."], warnings: [] };
  }
  const scanned = maskSql(sql);
  const errors = [...scanned.errors];
  const masked = scanned.masked;
  const destructive = [
    [/\bDROP\s+(?:TABLE|SCHEMA|DATABASE|FUNCTION|PROCEDURE|POLICY)\b/i, "Destructive DROP statement detected."],
    [/\bTRUNCATE\b/i, "TRUNCATE statement detected."],
    [/\bDELETE\s+FROM\b/i, "DELETE statement detected."],
    [/\bALTER\s+TABLE\b[\s\S]*?\bDROP\s+COLUMN\b/i, "DROP COLUMN statement detected."],
    [/\bCOPY\b[\s\S]*?\bPROGRAM\b/i, "COPY PROGRAM is not permitted."]
  ];
  for (const [pattern, message] of destructive) {
    if (pattern.test(masked)) errors.push(message);
  }
  return { ok: errors.length === 0, errors, warnings: [] };
}

export function lintMigration(sql) {
  return lintSql(sql);
}

export function isSqlSafe(sql) {
  return lintSql(sql).ok;
}
