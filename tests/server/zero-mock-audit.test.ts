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
  { label: "/__demo route link", regex: /\/__demo\b/ },
  { label: "Demo Control Center", regex: /Demo Control Center/i },
  { label: "Panel Pemulihan demo", regex: /Panel Pemulihan/i },
  { label: "Peran/Rute/Akun Demo", regex: /(?:Peran|Rute|Akun)\s+Demo/i },
  { label: "Simulasi Demo/Frontend/Server", regex: /Simulasi\s+(?:Demo|Frontend|Setujui|Tolak)|simulasi\s+(?:server|QRIS)/i },
  { label: "Unsplash hardcoded URL", regex: /images\.unsplash\.com/ },
  { label: "DEMO-2026- NIM", regex: /DEMO-2026-/ },
  { label: "@example.test dummy email", regex: /@example\.test\b/ },
  { label: "/assets/demo/ path", regex: /\/assets\/demo\// },
  { label: "Hardcoded showcase/roster arrays", regex: /\b(?:BUSINESS_DATA|ACHIEVEMENT_DATA|ROSTER_MEMBERS|qrisDemoUrl)\b/ },
];

const SCREEN_CODE_RE =
  /\b(?:PUB|AUTH|PER|ORG|WRK|COR|FIN|DOC|LPJ|EVT|DIR|CMS|ADM|SYS|SHR|CAL|TKT|ATT)-[0-9]{2,3}\b|Screen ID:/;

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

  it("contains zero visible frontend screen-code badges in TSX UI", () => {
    const violations: string[] = [];
    for (const file of files) {
      if (!file.endsWith(".tsx")) continue;
      const rel = path.relative(process.cwd(), file).replace(/\\/g, "/");
      const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
      lines.forEach((line, idx) => {
        const trimmed = line.trim();
        if (
          trimmed.startsWith("//") ||
          trimmed.startsWith("*") ||
          trimmed.startsWith("/*") ||
          trimmed.startsWith("{/*")
        ) {
          return;
        }
        if (SCREEN_CODE_RE.test(line)) {
          violations.push(`${rel}:${idx + 1} -> ${trimmed}`);
        }
      });
    }
    expect(violations).toEqual([]);
  });
});
