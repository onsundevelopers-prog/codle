export function createDiff(file: string, before: string, after: string): string {
  if (before === after) {
    return "";
  }
  const oldLines = before.split("\n");
  const newLines = after.split("\n");
  let first = 0;
  while (first < oldLines.length && first < newLines.length && oldLines[first] === newLines[first]) {
    first += 1;
  }
  let oldLast = oldLines.length - 1;
  let newLast = newLines.length - 1;
  while (oldLast >= first && newLast >= first && oldLines[oldLast] === newLines[newLast]) {
    oldLast -= 1;
    newLast -= 1;
  }

  const oldChanged = oldLines.slice(first, oldLast + 1);
  const newChanged = newLines.slice(first, newLast + 1);
  const beforeContext = oldLines.slice(Math.max(0, first - 3), first);
  const afterContext = oldLines.slice(oldLast + 1, Math.min(oldLines.length, oldLast + 4));

  const out: string[] = [
    `--- a/${file}`,
    `+++ b/${file}`,
    `@@ -${first + 1},${oldChanged.length} +${first + 1},${newChanged.length} @@`,
  ];
  for (const line of beforeContext) {
    out.push(` ${line}`);
  }
  for (const line of oldChanged) {
    out.push(`-${line}`);
  }
  for (const line of newChanged) {
    out.push(`+${line}`);
  }
  for (const line of afterContext) {
    out.push(` ${line}`);
  }
  if (out.length > 220) {
    return `${out.slice(0, 220).join("\n")}\n... diff truncated ...`;
  }
  return out.join("\n");
}
