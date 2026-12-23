// scrollcraft restraint rules (global UI gate) and the pre-order notice, as tests.
// Static, grep-style: they fail when a template tell returns or when a motion
// rule is broken. They do not replace measuring the rendered page.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === "admin" || e.name === "node_modules") continue;
      walk(p, out);
    } else if (/\.(tsx|ts)$/.test(e.name) && !/\.test\./.test(e.name)) out.push(p);
  }
  return out;
}

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

const files = [...walk(path.join(ROOT, "app")), ...walk(path.join(ROOT, "components"))].map((f) => ({
  rel: path.relative(ROOT, f).replace(/\\/g, "/"),
  src: stripComments(fs.readFileSync(f, "utf8")),
}));

function offenders(re: RegExp) {
  return files.filter((f) => re.test(f.src)).map((f) => f.rel);
}

describe("scrollcraft restraint: template tells stay out", () => {
  it("never uses transition: all", () => {
    expect(offenders(/transition-all|transition:\s*all/)).toEqual([]);
  });
  it("never uses gradient text", () => {
    expect(offenders(/bg-clip-text/)).toEqual([]);
  });
  it("never uses a coloured left-edge accent stripe", () => {
    expect(offenders(/border-l-(?:[1-9]|\[)/)).toEqual([]);
  });
  it("has no em dash in visible copy (page titles, schema names and internal tags excepted)", () => {
    const keep = [/SITE_NAME\}/, /\btitle:/, /\bname:/, /source=/, /DRAFT/];
    const bad: string[] = [];
    for (const f of files.filter((x) => !x.rel.startsWith("app/api/"))) {
      f.src.split("\n").forEach((line, i) => {
        if (line.includes("—") && !keep.some((re) => re.test(line))) bad.push(`${f.rel}:${i + 1}`);
      });
    }
    expect(bad).toEqual([]);
  });
  it("has no em dash in the copy that lives in data files", () => {
    for (const rel of ["data/products.json", "lib/journal-entries.ts"]) {
      expect(fs.readFileSync(path.join(ROOT, rel), "utf8"), rel).not.toContain("—");
    }
  });
  it("has no em dash in the customer-facing button and notice strings", () => {
    const labels = fs.readFileSync(path.join(ROOT, "lib/plan-labels.ts"), "utf8");
    expect(stripComments(labels)).not.toContain("—");
    const checkout = files.find((f) => f.rel === "app/checkout/page.tsx")!;
    expect(checkout.src).not.toMatch(/CTA\.pay\}\s*—/);
  });
});

describe("scrollcraft motion rules", () => {
  const css = fs.readFileSync(path.join(ROOT, "app/globals.css"), "utf8");

  it("scroll-driven animation only runs when motion is allowed and supported", () => {
    const re = /^\s+animation-timeline:/gm;
    let m: RegExpExecArray | null;
    let seen = 0;
    while ((m = re.exec(css))) {
      seen++;
      const before = css.slice(0, m.index);
      const media = before.slice(before.lastIndexOf("@media"));
      expect(media.startsWith("@media (prefers-reduced-motion: no-preference)")).toBe(true);
      expect(before.slice(before.lastIndexOf("@supports"))).toMatch(/^@supports \(animation-timeline: view\(\)\)/);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("the reveal animates transform and opacity only", () => {
    const kf = css.match(/@keyframes sc-reveal\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
    expect(kf).toMatch(/opacity/);
    expect(kf).toMatch(/transform/);
    expect(kf).not.toMatch(/\b(width|height|top|left|margin|padding)\s*:/);
  });

  it("print shows everything", () => {
    expect(css).toMatch(/@media print\s*\{\s*\.sc-reveal\s*\{\s*animation:\s*none/);
  });

  it("scroll reveals never touch money or legal surfaces", () => {
    const regulated = /^(app\/(cart|checkout|order|account|terms|privacy|sms-terms|contact|unsubscribed)\/|components\/(Cart|Checkout|Purchase|StickyPurchase|Account))/;
    const bad = files.filter((f) => regulated.test(f.rel) && f.src.includes("sc-reveal")).map((f) => f.rel);
    expect(bad).toEqual([]);
  });
});

describe("pre-order notice (pre-order only until launch)", () => {
  it("is defined once and read by the product page, bag, checkout and confirmation", () => {
    const labels = fs.readFileSync(path.join(ROOT, "lib/plan-labels.ts"), "utf8");
    expect(labels).toMatch(/export const PREORDER/);
    for (const rel of [
      "components/PurchaseOptions.tsx",
      "components/CartPageContent.tsx",
      "app/checkout/page.tsx",
      "app/order/[id]/page.tsx",
    ]) {
      const f = files.find((x) => x.rel === rel);
      expect(f, rel).toBeDefined();
      expect(f!.src, rel).toMatch(/\bPREORDER\./);
    }
  });
  it("states no ship date and no charge timing the owner has not given", () => {
    const labels = fs.readFileSync(path.join(ROOT, "lib/plan-labels.ts"), "utf8");
    const block = labels.slice(labels.indexOf("export const PREORDER"));
    expect(block).not.toMatch(/20\d\d|Q[1-4]|charged|billed/i);
  });
});
