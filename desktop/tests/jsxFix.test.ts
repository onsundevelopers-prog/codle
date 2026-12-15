import assert from "node:assert/strict";
import test from "node:test";

import { closeUnclosedJsx } from "../electron/core/jsxFix";

test("closes a missing tag before the semicolon", () => {
  const input = "const App = () => <div><span>Hello</span>;\n";
  const result = closeUnclosedJsx(input);
  assert.ok(result);
  assert.match(result.content, /<\/span><\/div>;/);
});

test("closes a missing tag inside a parenthesized return", () => {
  const input = `const App = () => (
  <div>
    <h1>Hello</h1>
  );
`;
  const result = closeUnclosedJsx(input);
  assert.ok(result);
  assert.match(result.content, /<\/h1>\s*<\/div>\s*\)/);
});

test("does not touch balanced JSX", () => {
  assert.equal(closeUnclosedJsx("const App = () => <div><br /><span>Hi</span></div>;"), null);
});

test("does not guess when closing tags are mismatched", () => {
  const input = "const App = () => <div><span>Hello</div>;";
  assert.equal(closeUnclosedJsx(input), null);
});
