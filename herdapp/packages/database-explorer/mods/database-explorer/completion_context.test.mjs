import assert from "node:assert/strict";
import test from "node:test";
import { sqlCompletionContext } from "./completion_context.js";

const complete = (source, engine = "postgres") => sqlCompletionContext(source.replace("¦", ""), source.indexOf("¦"), engine);

test("completion resolves real FROM and JOIN aliases without changing the qualifier", () => {
  const examples = [
    ["SELECT b.ti¦tle FROM books b", "postgres", undefined, "books"],
    ["SELECT b.ti¦ FROM public.authors a JOIN library.books AS b ON b.author=a.id", "postgres", "library", "books"],
    ['SELECT "book alias".ti¦ FROM "Db Schema"."Books" AS "book alias"', "postgres", "Db Schema", "Books"],
    ["SELECT `book alias`.ti¦ FROM `demo`.`Books` AS `book alias`", "mysql", "demo", "Books"],
    ["SELECT b.ti¦ FROM library.books b", "oracle", "LIBRARY", "BOOKS"],
    ["SELECT b.ti¦ FROM [library books] AS b", "sqlite", undefined, "library books"],
    ["SELECT b.ti¦ FROM library.books /* a comment */ AS b", "postgres", "library", "books"],
    ["SELECT b.ti¦ FROM books b WHERE a IS DISTINCT FROM b", "postgres", undefined, "books"],
    ["SELECT library.books.ti¦ FROM library.books", "postgres", "library", "books"],
  ];
  for (const [sql, engine, schema, table] of examples) {
    const ctx = complete(sql, engine);
    assert.ok(ctx, sql);
    assert.deepEqual([ctx.Table, ctx.Schema, ctx.prefix], [table, schema, "ti"], sql);
    assert.equal(ctx.text.slice(ctx.start, ctx.end), sql.includes("tle") ? "title" : "ti", sql);
  }
});

test("alias lookups use the current SELECT scope and never guess derived column sources", () => {
  assert.equal(complete("SELECT coalesce(b.ti¦, '') FROM books b").Table, "books");
  assert.equal(complete("SELECT b.id FROM books b WHERE EXISTS (SELECT b.ti¦ FROM authors a)").Table, "books");
  assert.equal(complete("SELECT b.id FROM books b WHERE EXISTS (SELECT b.ti¦ FROM branches b)").Table, "branches");
  assert.equal(complete("SELECT b.id FROM books b; SELECT b.ti¦ FROM branches b").Table, "branches");
  assert.equal(complete("SELECT b.ti¦ FROM books b JOIN authors b ON true"), null);
  assert.equal(complete("SELECT x.ti¦ FROM (SELECT title FROM books) x"), null);
  assert.equal(complete("WITH recent_books(id) AS (SELECT id FROM books) SELECT x.ti¦ FROM recent_books x"), null);
  assert.equal(complete("SELECT o.ti¦ FROM books b").Table, "o", "an explicit physical qualifier still works");
});

test("no catalog lookups inside SQL literals, quoted identifiers or comments", () => {
  const negative = [
    ["SELECT 'text b.ti¦ more' FROM books b", "sqlite"],
    ["SELECT 'unclosed b.ti¦", "postgres"],
    ["SELECT $$text b.ti¦$$ FROM books b", "postgres"],
    ["SELECT $tag$text b.ti¦$tag$ FROM books b", "postgres"],
    [String.raw`SELECT E'escaped\' b.ti¦' FROM books b`, "postgres"],
    ["SELECT q'[text ' b.ti¦]' FROM books b", "oracle"],
    ['SELECT "b.ti¦" FROM books b', "mysql"],
    ['SELECT "b.ti¦" FROM books b', "postgres"],
    ["SELECT id -- b.ti¦\nFROM books b", "postgres"],
    ["SELECT id # b.ti¦\nFROM books b", "mariadb"],
    ["SELECT /* outer /* b.ti¦ */ still outer */ id FROM books b", "postgres"],
    ["SELECT /* unclosed b.ti¦", "sqlite"],
  ];
  for (const [sql, engine] of negative) assert.equal(complete(sql, engine), null, sql);
  assert.equal(complete("SELECT 'FROM other AS b', b.ti¦ FROM books b").Table, "books");
  assert.equal(complete("SELECT /* FROM other AS b */ b.ti¦ FROM books b").Table, "books");
});
