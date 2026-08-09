import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const stylesheetPath = resolve(scriptDirectory, "../apps/web/src/styles.css");
const stylesheet = readFileSync(stylesheetPath, "utf8");
const minimumPixels = 12;
const violations = [];

function lineNumber(offset) {
  return stylesheet.slice(0, offset).split("\n").length;
}

function inspectPixels(value, offset, property) {
  for (const match of value.matchAll(/(\d+(?:\.\d+)?)px/g)) {
    const pixels = Number(match[1]);
    if (pixels < minimumPixels) {
      violations.push({ property, value: match[0], line: lineNumber(offset + (match.index ?? 0)) });
    }
  }
}

for (const declaration of stylesheet.matchAll(/(?:font-size|font)\s*:\s*([^;}]+)/g)) {
  const value = declaration[1];
  const valueOffset = (declaration.index ?? 0) + declaration[0].indexOf(value);
  inspectPixels(value, valueOffset, declaration[0].split(":", 1)[0].trim());

  const relative = value.trim().match(/^(\d*\.?\d+)em\b/);
  if (relative && Number(relative[1]) < 1) {
    violations.push({ property: "font-size", value: relative[0], line: lineNumber(valueOffset) });
  }
}

for (const token of stylesheet.matchAll(/--type-[\w-]+\s*:\s*([^;}]+)/g)) {
  const value = token[1];
  inspectPixels(value, token.index ?? 0, token[0].split(":", 1)[0].trim());
}

if (violations.length > 0) {
  console.error(`Typography floor is ${minimumPixels}px. Found ${violations.length} violation(s):`);
  for (const violation of violations) {
    console.error(`  ${stylesheetPath}:${violation.line} ${violation.property}: ${violation.value}`);
  }
  process.exit(1);
}

console.log(`Typography floor OK: no font declarations below ${minimumPixels}px.`);
