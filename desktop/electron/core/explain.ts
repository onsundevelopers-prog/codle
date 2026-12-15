export interface Explanation {
  title: string;
  why: string;
  recommendation: string;
}

const TYPESCRIPT: Record<number, Explanation> = {
  1005: {
    title: "Expected a token",
    why: "The TypeScript parser found a token missing or in the wrong place. A bracket, comma, or operator is usually incomplete.",
    recommendation: "Read the line before this position. Check brackets, commas, and string quotes, then save again.",
  },
  2304: {
    title: "Name is not defined",
    why: "The code uses a name that is not imported, not declared in this file, and not available in the current scope.",
    recommendation: "Add the missing import or declaration, or correct the spelling. Let the editor complete the name to confirm the correct module.",
  },
  2322: {
    title: "Type is not assignable",
    why: "The value's type does not match the type the receiving variable, property, or parameter expects.",
    recommendation: "Change the value, widen the receiving type, or add a correct type guard. Prefer a real check over a type assertion.",
  },
  2339: {
    title: "Property does not exist",
    why: "The object's type does not declare this property. The property may be misspelled, optional, or defined on a different type.",
    recommendation: "Check the type definition, correct the property name, or narrow the object before using it.",
  },
  17001: {
    title: "JSX attribute expected",
    why: "The parser expected a JSX attribute after the tag name, but found something else. A stray character or missing `>` can cause this.",
    recommendation: "Check the opening tag's attributes and its closing `>`.",
  },
  17002: {
    title: "JSX expression expected",
    why: "A JSX expression contains an incomplete value, such as a missing closing brace or an empty expression.",
    recommendation: "Check the braces inside the JSX and make sure each expression has a value.",
  },
  17004: {
    title: "JSX is not enabled",
    why: "The file contains JSX, but the compiler options do not enable JSX for this file type.",
    recommendation: "Use a `.tsx` file extension or set `jsx` in `tsconfig.json`. Codle never changes compiler settings without a preview.",
  },
  17008: {
    title: "JSX element has no closing tag",
    why: "A JSX tag was opened but never closed. JSX requires every non-void element to have a matching closing tag.",
    recommendation: "Add the missing closing tag after the element's children. Codle can prepare a conservative fix and verify it with the TypeScript parser.",
  },
  7031: {
    title: "Binding element implicitly has a type",
    why: "The parameter or destructured binding has no type, and the compiler is in a strict mode that does not allow an implicit `any`.",
    recommendation: "Add a precise parameter type or type the object being destructured.",
  },
};

export function explainTypeScript(
  code: number,
  message: string,
  fallbackTitle = "TypeScript error",
): Explanation {
  const known = TYPESCRIPT[code];
  if (known) return known;
  return {
    title: fallbackTitle,
    why: `The TypeScript compiler reported this at this position: ${message}`,
    recommendation:
      "Read the reported line and the line above it. Fix the smallest cause, then run the TypeScript check again.",
  };
}

export function explainPython(message: string): Explanation {
  if (/unexpected EOF|was never closed|expected an indented block/i.test(message)) {
    return {
      title: "Python syntax is incomplete",
      why: "The Python parser reached the end of the file while a block, bracket, or string was still open.",
      recommendation: "Close the block, bracket, or string. Check indentation in the lines above the error.",
    };
  }
  if (/invalid syntax/i.test(message)) {
    return {
      title: "Python syntax error",
      why: "The Python parser could not read this line as valid Python.",
      recommendation: "Check the operator, colon, comma, and parentheses on this line and the line above it.",
    };
  }
  return {
    title: "Python syntax error",
    why: message,
    recommendation: "Fix the reported line, then run the Python check again.",
  };
}

export function titleFromMessage(message: string): string {
  const first = message.split("\n")[0].replace(/\s+/g, " ").trim();
  return first.length > 90 ? `${first.slice(0, 87)}...` : first || "Code problem";
}
