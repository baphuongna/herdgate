// A small, read-only completion lexer, not the engine's SQL policy or grammar.
// Keep token offsets in UTF-16 because Herdr's editor uses those offsets.
const MAX_TEXT = 128 * 1024;
const WS = /\s/;
const LETTER = /[A-Za-z_\u0080-\uFFFF]/;
const WORD = /[A-Za-z0-9_$\u0080-\uFFFF]/;
const NEXT_CLAUSE = new Set((
  "AS ON USING WHERE GROUP HAVING ORDER LIMIT OFFSET FETCH UNION EXCEPT INTERSECT MINUS JOIN LEFT RIGHT FULL INNER OUTER CROSS " +
  "NATURAL WINDOW FOR QUALIFY CONNECT START MODEL MATCH_RECOGNIZE PIVOT UNPIVOT SAMPLE RETURNING INTO SELECT FROM LATERAL APPLY " +
  "PARTITION USE FORCE IGNORE INDEX WITH TABLESAMPLE ONLY"
).split(" "));

function lex(sql, caret, engine) {
  const mysql = engine === "mysql" || engine === "mariadb";
  const pg = engine === "postgres";
  const tokens = [];
  const parent = [-1];
  let scope = 0, statement = 0, activeScope = 0, activeStatement = 0;
  const wordChar = (c) => c && (WORD.test(c) || (engine === "oracle" && c === "#"));
  const space = (c) => c && WS.test(c);
  const emit = (kind, value, start, end) => tokens.push({ kind, value, start, end, scope, statement });
  const inProtected = (from, end, open) => from <= caret && (caret < end || (open && caret === end));

  for (let i = 0; i < sql.length;) {
    const start = i;
    if (i <= caret) [activeScope, activeStatement] = [scope, statement];
    const c = sql[i];
    if (space(c)) { i++; continue; }
    if ((c === "#" && mysql) || (sql.startsWith("--", i) && (!mysql || !sql[i + 2] || sql.charCodeAt(i + 2) <= 32))) {
      while (i < sql.length && sql[i] !== "\r" && sql[i] !== "\n") i++;
      if (inProtected(start, i, true)) return null;
      continue;
    }
    if (sql.startsWith("/*", i)) {
      let level = 1;
      i += 2;
      while (i < sql.length && level) {
        if (sql.startsWith("*/", i)) { level--; i += 2; }
        else if (pg && sql.startsWith("/*", i)) { level++; i += 2; }
        else i++;
      }
      if (inProtected(start, i, level !== 0)) return null;
      continue;
    }
    let closing = "", content = i;
    if (pg && c === "$") {
      let j = i + 1;
      if (LETTER.test(sql[j] ?? "")) while (wordChar(sql[j]) && sql[j] !== "$") j++;
      if (sql[j] === "$") {
        content = j + 1;
        closing = sql.slice(i, content);
      }
    } else if (engine === "oracle") {
      const prefix = /^(?:nq|q)'/i.exec(sql.slice(i, i + 3));
      if (prefix) {
        const delimiter = sql[i + prefix[0].length];
        if (!delimiter || space(delimiter)) return null;
        content = i + prefix[0].length + 1;
        closing = ({ "[": "]", "{": "}", "(": ")", "<": ">" }[delimiter] ?? delimiter) + "'";
      }
    }
    if (closing) {
      const j = sql.indexOf(closing, content);
      i = j < 0 ? sql.length : j + closing.length;
      if (inProtected(start, i, j < 0)) return null;
      emit("literal", "", start, i);
      continue;
    }
    const escapes = pg && (c === "e" || c === "E") && sql[i + 1] === "'";
    const mark = escapes ? "'" : c;
    if (mark === "'" || mark === '"' || ((mysql || engine === "sqlite") && mark === "`") || (engine === "sqlite" && mark === "[")) {
      const endMark = mark === "[" ? "]" : mark;
      const literal = mark === "'" || (mysql && mark === '"');
      const body = i + (escapes ? 2 : 1);
      i = body;
      let closed = false;
      while (i < sql.length) {
        const ch = sql[i++];
        if (ch === "\\" && escapes) { i = Math.min(i + 1, sql.length); continue; }
        // The escape mode could depend on a session setting. Do not guess.
        if (ch === "\\" && (mysql || (pg && mark === "'"))) return null;
        if (ch !== endMark) continue;
        if (mark !== "[" && sql[i] === endMark) { i++; continue; }
        closed = true;
        break;
      }
      if (inProtected(start, i, !closed)) return null;
      const name = literal || !closed ? "" : sql.slice(body, i - 1).split(endMark + endMark).join(endMark);
      emit(literal || !closed ? "literal" : "quoted", name, start, i);
      continue;
    }
    if (wordChar(c)) {
      while (wordChar(sql[i])) i++;
      emit("word", sql.slice(start, i), start, i);
      continue;
    }
    emit("symbol", c, start, ++i);
    if (c === "(") { parent.push(scope); scope = parent.length - 1; }
    else if (c === ")" && scope) scope = parent[scope];
    else if (c === ";" && scope === 0) statement++;
  }
  if (caret === sql.length) [activeScope, activeStatement] = [scope, statement];
  return { tokens, parent, scope: activeScope, statement: activeStatement };
}

const symbol = (t, value) => t?.kind === "symbol" && t.value === value;
const keyword = (t, value) => t?.kind === "word" && t.value.toUpperCase() === value;
const identifier = (t) => t?.kind === "quoted" ? Boolean(t.value) : t?.kind === "word" && LETTER.test(t.value[0]);
const identName = (token, engine) => token.kind === "quoted" ? token.value : engine === "oracle" ? token.value.toUpperCase()
  : engine === "postgres" ? token.value.toLowerCase() : token.value;
const matchName = (name, engine) => engine === "sqlite" ? name.toLowerCase() : name;

// Closing parentheses belong to their inner scope, so this top-level list
// contains each opening paren but not the contents. We don't complete CTE or
// derived columns; mark their aliases to avoid looking up a real table by mistake.
function withNames(tokens, engine, known) {
  if (!keyword(tokens[0], "WITH")) return;
  let i = keyword(tokens[1], "RECURSIVE") ? 2 : 1;
  while (identifier(tokens[i])) {
    const name = identName(tokens[i++], engine);
    if (symbol(tokens[i], "(")) i++; // Optional CTE column list.
    if (!keyword(tokens[i++], "AS")) return;
    if (keyword(tokens[i], "NOT")) i++;
    if (keyword(tokens[i], "MATERIALIZED")) i++;
    if (!symbol(tokens[i++], "(")) return;
    known.add(matchName(name, engine));
    if (!symbol(tokens[i++], ",")) return;
  }
}

function resolveQualifier(context, name, engine) {
  const scopes = [];
  for (let s = context.scope; s >= 0; s = context.parent[s]) scopes.push(s);
  const groups = new Map(scopes.map((s) => [s, []]));
  for (const token of context.tokens) {
    if (token.statement === context.statement && groups.has(token.scope)) groups.get(token.scope).push(token);
  }
  const ctes = new Set();
  for (const s of scopes) withNames(groups.get(s), engine, ctes);
  for (const s of scopes) {
    const tokens = groups.get(s);
    if (!tokens.some((t) => keyword(t, "SELECT"))) continue;
    const matches = [];
    let beforeFrom = false, inFrom = false;
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (keyword(token, "SELECT")) { beforeFrom = true; inFrom = false; continue; }
      if (token.kind === "word" && ["WHERE", "GROUP", "HAVING", "ORDER", "LIMIT", "UNION", "EXCEPT", "INTERSECT"].includes(token.value.toUpperCase())) {
        beforeFrom = inFrom = false;
        continue;
      }
      if (keyword(token, "FROM")) {
        if (!beforeFrom || keyword(tokens[i - 1], "DISTINCT")) continue;
        beforeFrom = false;
        inFrom = true;
      } else if (!inFrom || !keyword(token, "JOIN")) continue;
      let next = i + 1;
      if (keyword(tokens[next], "LATERAL") || keyword(tokens[next], "ONLY")) next++;
      let table, schema, derived = false;
      if (symbol(tokens[next], "(")) {
        derived = true;
        next++;
      } else if (identifier(tokens[next])) {
        table = identName(tokens[next++], engine);
        if (symbol(tokens[next], ".") && identifier(tokens[next + 1])) {
          schema = table;
          table = identName(tokens[next + 1], engine);
          next += 2;
        }
        if (symbol(tokens[next], ".") || symbol(tokens[next], "@")) continue;
        if (symbol(tokens[next], "(")) { derived = true; next++; }
        if (!schema && ctes.has(matchName(table, engine))) derived = true;
      } else continue;
      if (keyword(tokens[next], "AS")) next++;
      const alias = tokens[next];
      const label = identifier(alias) && (alias.kind === "quoted" || !NEXT_CLAUSE.has(alias.value.toUpperCase()))
        ? identName(alias, engine) : table;
      if (label && matchName(label, engine) === matchName(name, engine))
        matches.push(derived ? null : { Table: table, Schema: schema });
    }
    if (matches.length) return matches.length === 1 ? matches[0] : null;
  }
  return undefined;
}

export function sqlCompletionContext(text, caret, engine) {
  if (text.length > MAX_TEXT || caret < 0 || caret > text.length) return null;
  const context = lex(text, caret, engine);
  if (!context) return null;
  const tokens = context.tokens;
  let start = caret, end = caret, previous = -1;
  for (let i = 0; i < tokens.length && tokens[i].start <= caret; i++) {
    const token = tokens[i];
    if (token.scope !== context.scope || token.statement !== context.statement) continue;
    if (token.kind === "word" && caret <= token.end) {
      if (!identifier(token) || token.end - token.start > 512) return null;
      start = token.start;
      end = token.end;
      previous = i - 1;
      break;
    }
    if (token.end <= caret) previous = i;
  }
  if (/[.`'"]/.test(text[end] ?? "") || (start === caret && /[`'"\]]/.test(text[caret - 1] ?? ""))) return null;
  const parts = [];
  while (symbol(tokens[previous], ".")) {
    const part = tokens[previous - 1];
    if (parts.length === 2 || !identifier(part) || part.statement !== context.statement || part.scope !== context.scope) return null;
    parts.unshift(identName(part, engine));
    previous -= 2;
  }
  const target = parts.length === 1 ? resolveQualifier(context, parts[0], engine) : undefined;
  if (target === null) return null;
  return {
    text, caret, start, end, prefix: text.slice(start, caret),
    Table: target ? target.Table : parts.at(-1), Schema: target ? target.Schema : parts.length === 2 ? parts[0] : undefined,
  };
}
