/**
 * Decide whether a finding carries a real, applicable fix.
 *
 * A comment-only marker such as `# FIXME(codle): ...` leaves the original
 * problem in place. Codle must not present that as an automatic fix or count
 * it as repaired. Pure module so the policy can be tested without VS Code.
 */

const NOTE_ONLY = /FIXME\(codle\)|TODO\(codle\)/i;

export function isNoteOnlyFix(fixCode: string | null | undefined): boolean {
  return typeof fixCode === "string" && NOTE_ONLY.test(fixCode);
}

export function canApplyFix(issue: {
  fix_code?: string | null;
  originalText?: string;
}): boolean {
  if (issue.fix_code === null || issue.fix_code === undefined) {
    return false;
  }
  if (isNoteOnlyFix(issue.fix_code)) {
    return false;
  }
  const fix = issue.fix_code.trim();
  if (fix === "") {
    // An empty fix deletes the flagged line. Only useful when there is a line.
    return Boolean(issue.originalText && issue.originalText.trim());
  }
  if (issue.originalText !== undefined && fix === issue.originalText.trim()) {
    // A no-op replacement would report success without changing anything.
    return false;
  }
  return true;
}
