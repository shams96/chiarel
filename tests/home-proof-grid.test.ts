// The ingredients band is a hairline grid: the list background is the champagne
// colour and the cards sit on 1px gaps. A column with no card shows as a solid
// tan block, so the column count must equal the number of cards (it was left at
// four after a card was retired in #172).
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("HomeProof ingredient grid", () => {
  const src = fs.readFileSync(path.resolve(__dirname, "../components/home/HomeProof.tsx"), "utf8");
  const cards = (src.match(/^\s+name: "/gm) ?? []).length;

  it("has a column for every card and no empty cell", () => {
    expect(cards).toBeGreaterThan(0);
    const cols = [...src.matchAll(/(?:^|\s)(?:[a-z]+:)?grid-cols-(\d+)/g)].map((m) => Number(m[1]));
    // The widest layout must not have more columns than cards.
    expect(Math.max(...cols)).toBeLessThanOrEqual(cards);
    // A 2-column layout with an odd number of cards also leaves an empty cell.
    if (cards % 2 === 1) expect(src).not.toMatch(/[a-z]+:grid-cols-2/);
  });
});
