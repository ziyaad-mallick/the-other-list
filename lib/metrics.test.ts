import { describe, expect, it } from "vitest";
import people from "../data/people.json";
import companies from "../data/companies.json";
import * as m from "./metrics";

type C = (typeof companies)[keyof typeof companies];
const co = (k: string) => (companies as Record<string, C>)[k];
const rows = people.map((p) => ({
  id: p.id,
  ranked: p.ranked,
  forbesRank: p.forbes.rank,
  heldByOthers: p.value_held_by_others_usd,
  hasCompany: p.company != null,
  auditRank: p.audit?.rank ?? null,
}));

describe("parity with the Python pipeline", () => {
  const publicPeople = people.filter((p) => p.company != null);
  it.each(publicPeople.map((p) => [p.id, p] as const))("%s share kept and held by others", (_, p) => {
    const cap = co(p.company!).market_cap_usd.value;
    expect(m.shareKeptPct(p.stake_usd!.value, cap)).toBeCloseTo(p.share_kept_pct!, 6);
    expect(m.heldByOthers(p.stake_usd!.value, cap)).toBeCloseTo(p.value_held_by_others_usd!, -3);
  });
  it.each(Object.keys(companies))("%s GDP contribution", (k) => {
    const c = co(k);
    const e = c.ebitda_usd ? c.ebitda_usd.value : null;
    const g = m.gdpContribution(e, c.payroll_usd ? c.payroll_usd.value : null);
    expect(g == null ? null : Math.round(g)).toBe(c.gdp_contribution_usd ? Math.round(c.gdp_contribution_usd.value) : null);
  });
  it("value rank matches the pipeline", () => {
    m.valueOrder(rows)
      .filter((r) => r.ranked)
      .forEach((r, i) => {
        expect(people.find((p) => p.id === r.id)!.value_rank).toBe(i + 1);
      });
  });
});

describe("Top-100 anatomy and rank deltas", () => {
  const d = m.rankDeltas(rows);
  it("deltas are bounded by list size and null for unranked rows", () => {
    const unrankedCount = people.filter((p) => !p.ranked).length;
    for (const v of d.values()) if (v != null) expect(Math.abs(v)).toBeLessThan(people.length);
    expect([...d.values()].filter((v) => v == null)).toHaveLength(unrankedCount);
  });
  it("Top-100 anatomy buckets sum to exactly 100", () => {
    const a = m.top100Anatomy(
      people.map((p) => ({ in_top_100: p.in_top_100, category: p.category, netWorth: p.forbes.net_worth_usd })),
    );
    expect(a.total).toBe(100);
    expect(a.builders + a.heirsAndHired + a.opaque).toBe(100);
    expect(a.builders).toBe(37);
    expect(a.heirsAndHired).toBe(33);
    expect(a.opaque).toBe(30);
  });
  it("valueOrder puts Tier-1 unranked builders before Tier-5 resource fortunes", () => {
    const ordered = m.valueOrder(rows);
    const idxTier1 = ordered.findIndex((r) => r.id === "michael-bloomberg");
    const idxTier5 = ordered.findIndex((r) => r.id === "suleiman-kerimov");
    expect(idxTier1).toBeGreaterThan(-1);
    expect(idxTier5).toBeGreaterThan(idxTier1);
  });
  it("dedupeByCompany collapses shared companies like Walmart", () => {
    const { unique, counts } = m.dedupeByCompany(people);
    expect(unique.length).toBe(Object.keys(companies).length);
    expect(counts.get("WMT")).toBe(5);
  });
  it("computes per-$1-kept ratio and combined S&P 500 weight", () => {
    expect(m.othersPerDollarKept(100, 1000)).toBe(9);
    expect(m.othersPerDollarKept(0, 1000)).toBeNull();
    const w = m.sp500CombinedWeight(
      people.filter((p) => p.in_top_100 && p.ranked),
      (k) => co(k).sp500_weight_pct?.value ?? null,
    );
    expect(w).toBeGreaterThan(25);
    expect(w).toBeLessThan(65);
  });
});

describe("edge cases", () => {
  it("bounds share kept", () => {
    expect(m.shareKeptPct(2, 1)).toBe(100);
    expect(m.shareKeptPct(-1, 1)).toBe(0);
  });
  it("401(k) exposure is null outside the S&P 500", () => {
    expect(m.indexExposure(50000, null)).toBeNull();
    expect(m.indexExposure(50000, 4)).toBe(2000);
  });
});

describe("headline totals", () => {
  const top100People = people.filter((p) => p.in_top_100);
  const t = m.builtTotals(
    top100People.map((p) => ({ ranked: p.ranked, company: p.company, stake: p.stake_usd?.value ?? null })),
    (k) => ({
      cap: co(k).market_cap_usd.value,
      jobs: co(k).jobs.value,
      taxes: co(k).cash_taxes_paid_usd?.value ?? 0,
      capex: co(k).capex_usd?.value ?? 0,
      rd: co(k).rd_usd?.value ?? 0,
    }),
  );
  it("counts each Top-100 builder company once (Alphabet has 2 ranked co-founders)", () => {
    expect(t.people).toBe(37);
    expect(t.companies).toBe(36);
    expect(t.taxes).toBeGreaterThan(1e11);
    expect(t.capexAndRd).toBeGreaterThan(4e11);
  });
  it("others + kept = total", () => {
    expect(t.others + t.kept).toBeCloseTo(t.cap, -3);
    expect(t.keptPct).toBeGreaterThan(0);
    expect(t.keptPct).toBeLessThan(100);
  });
});

describe("pay benchmark and per-employee figures", () => {
  it("median pay vs the BLS US median", () => {
    expect(m.vsUsMedian(282_050, 50_980)!.toFixed(1)).toBe("5.5");
    expect(m.vsUsMedian(40_206, 50_980)!.toFixed(1)).toBe("0.8");
    expect(m.vsUsMedian(30_520, 50_980)!.toFixed(1)).toBe("0.6");
    expect(m.vsUsMedian(null, 50_980)).toBeNull();
  });
  it("per-employee", () => {
    expect(m.perEmployee(6e9, 42_000)).toBeCloseTo(142_857, 0);
    expect(m.perEmployee(null, 10)).toBeNull();
    expect(m.perEmployee(1, 0)).toBeNull();
  });
});
