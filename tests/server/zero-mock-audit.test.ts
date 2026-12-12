import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const SRC_DIR = path.resolve(process.cwd(), "src");

function collectSourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectSourceFiles(full, acc);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

const FORBIDDEN_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "@/lib/mock import", regex: /@\/lib\/mock/ },
  { label: "DEMO_PASSWORD", regex: /\bDEMO_PASSWORD\b/ },
  { label: "DEMO-TKT- token", regex: /DEMO-TKT-/ },
  { label: "MP-DEMO- code", regex: /MP-DEMO-/ },
  { label: "OP-DEMO-DESK", regex: /OP-DEMO-DESK/ },
  { label: "usr-demo- id", regex: /usr-demo-/ },
  { label: "hipmi-central-demo:", regex: /hipmi-central-demo:/ },
  { label: "localhost:8400/live.js", regex: /localhost:8400\/live\.js/ },
  { label: "FileReader readAsDataURL", regex: /readAsDataURL/ },
];

describe("Zero-mock & security hygiene audit", () => {
  const files = collectSourceFiles(SRC_DIR);

  it("removes src/lib/mock completely", () => {
    expect(fs.existsSync(path.join(SRC_DIR, "lib", "mock"))).toBe(false);
  });

  it("contains zero forbidden mock/demo/base64 patterns across src/**/*.{ts,tsx}", () => {
    const violations: string[] = [];
    for (const file of files) {
      const rel = path.relative(process.cwd(), file).replace(/\\/g, "/");
      const content = fs.readFileSync(file, "utf8");
      for (const { label, regex } of FORBIDDEN_PATTERNS) {
        if (regex.test(content)) {
          violations.push(`${rel} -> ${label}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
