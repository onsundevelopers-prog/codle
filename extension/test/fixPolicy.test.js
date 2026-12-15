"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

const { canApplyFix, isNoteOnlyFix } = require("../out/fixPolicy.js");

test("a comment marker is never an applicable fix", () => {
  assert.equal(isNoteOnlyFix("x = 1  # FIXME(codle): use a loop"), true);
  assert.equal(isNoteOnlyFix("padding: 50px; /* FIXME(codle): snap to 48px */"), true);
  assert.equal(isNoteOnlyFix("x = 1  // TODO(codle): refactor"), true);
  assert.equal(isNoteOnlyFix("return db.execute(sql, (name,))"), false);
  assert.equal(isNoteOnlyFix(null), false);
});

test("accepts a real replacement and a deletion of a flagged line", () => {
  assert.equal(
    canApplyFix({ fix_code: "return db.execute(sql, (name,))", originalText: "return db.execute(sql + name)" }),
    true
  );
  assert.equal(canApplyFix({ fix_code: "", originalText: "console.log(secret);" }), true);
});

test("rejects missing, note-only, unchanged and empty-without-source fixes", () => {
  assert.equal(canApplyFix({ fix_code: null, originalText: "x" }), false);
  assert.equal(canApplyFix({ fix_code: undefined, originalText: "x" }), false);
  assert.equal(
    canApplyFix({ fix_code: "x = 1  # FIXME(codle): fix it", originalText: "x = 1" }),
    false
  );
  assert.equal(canApplyFix({ fix_code: "x = 1", originalText: "x = 1" }), false);
  assert.equal(canApplyFix({ fix_code: "", originalText: "   " }), false);
  assert.equal(canApplyFix({ fix_code: "   " }), false);
  assert.equal(canApplyFix({ fix_code: "x = 2", originalText: "x = 1" }), true);
});
