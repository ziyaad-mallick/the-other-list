// The whole method as pure functions. The Python pipeline computes the same numbers;
// lib/metrics.test.ts checks the two agree on every row.

export type Ranked = {
  id: string;
  ranked: boolean;
  forbesRank: number;
  heldByOthers: number | null;
  hasCompany?: boolean;
};

export const shareKeptPct = (stake: number, marketCap: number) =>
  Math.min(100, Math.max(0, (stake / marketCap) * 100));

export const heldByOthers = (stake: number, marketCap: number) => Math.max(0, marketCap - stake);

export const ebitda = (operatingIncome: number, dAndA: number) => operatingIncome + dAndA;

export const gdpContribution = (ebitdaUsd: number | null, payrollUsd: number | null) =>
  ebitdaUsd == null || payrollUsd == null ? null : ebitdaUsd + payrollUsd;

export const payrollFloor = (jobs: number, medianPay: number) => jobs * medianPay;

/** Median pay as a multiple of the US all-workers median (BLS OEWS). */
export const vsUsMedian = (medianPay: number | null, usMedian: number) =>
  medianPay == null || usMedian <= 0 ? null : medianPay / usMedian;

/** A company-wide total spread over headcount, e.g. stock-based comp per employee. */
export const perEmployee = (total: number | null, jobs: number) =>
  total == null || jobs <= 0 ? null : total / jobs;

export const indexExposure = (balance: number, weightPct: number | null) =>
  weightPct == null ? null : (balance * weightPct) / 100;

/** Dollars held by other shareholders per $1 kept by the founder/family. */
export const othersPerDollarKept = (stake: number | null, marketCap: number | null) =>
  stake == null || stake <= 0 || marketCap == null ? null : Math.max(0, marketCap - stake) / stake;

/** Combined S&P 500 weight (%) across unique public companies in the provided rows. */
export const sp500CombinedWeight = (
  rows: { company: string | null }[],
  weightOf: (company: string) => number | null | undefined,
) => {
  const keys = [...new Set(rows.map((r) => r.company).filter((k): k is string => k != null))];
  return keys.reduce((sum, k) => sum + (weightOf(k) ?? 0), 0);
};

/** Forbes order: positions 1..n within this list (not necessarily identical to global Forbes rank when featured rows are present). */
export const forbesOrder = <T extends Ranked>(people: T[]) =>
  [...people].sort((a, b) => a.forbesRank - b.forbesRank || a.id.localeCompare(b.id));

/** Value order: ranked builders by value held by others, then unranked public-company rows, then opaque/private rows. */
export const valueOrder = <T extends Ranked>(people: T[]) => {
  const ranked = people
    .filter((p) => p.ranked)
    .sort((a, b) => (b.heldByOthers ?? 0) - (a.heldByOthers ?? 0) || a.forbesRank - b.forbesRank);
  const unrankedPublic = forbesOrder(people.filter((p) => !p.ranked && (p.hasCompany ?? p.heldByOthers != null)));
  const opaque = forbesOrder(people.filter((p) => !p.ranked && !(p.hasCompany ?? p.heldByOthers != null)));
  return [...ranked, ...unrankedPublic, ...opaque];
};

/** Places moved between the two views within this list. Positive = moves up. Null for unranked rows. */
export const rankDeltas = <T extends Ranked>(people: T[]) => {
  const f = new Map(forbesOrder(people).map((p, i) => [p.id, i + 1]));
  const v = new Map(valueOrder(people).map((p, i) => [p.id, i + 1]));
  return new Map(people.map((p) => [p.id, p.ranked ? f.get(p.id)! - v.get(p.id)! : null]));
};

/** The listed stake is under half the person's net worth: share kept describes only the listed company. */
export const minorityOfNetWorth = (stake: number, netWorth: number) => stake < netWorth / 2;

/** Headline totals over the ranked people: each company counted once, stakes summed across its ranked founders. */
export const builtTotals = (
  people: { ranked: boolean; company: string | null; stake: number | null }[],
  company: (k: string) => { cap: number; jobs: number; taxes?: number; capex?: number; rd?: number },
) => {
  const ranked = people.filter((p) => p.ranked && p.company != null && p.stake != null);
  const keys = [...new Set(ranked.map((p) => p.company!))];
  const cap = keys.reduce((s, k) => s + company(k).cap, 0);
  const kept = ranked.reduce((s, p) => s + p.stake!, 0);
  const jobs = keys.reduce((s, k) => s + company(k).jobs, 0);
  const taxes = keys.reduce((s, k) => s + (company(k).taxes ?? 0), 0);
  const capexAndRd = keys.reduce((s, k) => s + (company(k).capex ?? 0) + (company(k).rd ?? 0), 0);
  return {
    people: ranked.length,
    companies: keys.length,
    cap,
    kept,
    others: cap - kept,
    keptPct: cap > 0 ? (kept / cap) * 100 : 0,
    jobs,
    taxes,
    capexAndRd,
  };
};

/** Breakdown of the Forbes Top 100 into 3 mutually exclusive buckets. */
export const top100Anatomy = (
  people: { in_top_100: boolean; category: string; netWorth: number }[],
) => {
  const top = people.filter((p) => p.in_top_100);
  const builders = top.filter((p) => p.category === "builder");
  const heirsAndHired = top.filter((p) => p.category === "heir_or_hired");
  const opaque = top.filter((p) => p.category === "opaque");
  const sum = (arr: typeof top) => arr.reduce((s, x) => s + x.netWorth, 0);
  const totalWealth = sum(top);
  return {
    total: top.length,
    builders: builders.length,
    heirsAndHired: heirsAndHired.length,
    opaque: opaque.length,
    buildersWealth: sum(builders),
    heirsWealth: sum(heirsAndHired),
    opaqueWealth: sum(opaque),
    totalWealth,
  };
};

/** Keep one row per unique company when sorting by company-level metrics, preserving order. */
export const dedupeByCompany = <T extends { company: string | null }>(rows: T[]) => {
  const counts = new Map<string, number>();
  for (const r of rows) {
    if (r.company) counts.set(r.company, (counts.get(r.company) ?? 0) + 1);
  }
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const r of rows) {
    if (!r.company || seen.has(r.company)) continue;
    seen.add(r.company);
    unique.push(r);
  }
  return { unique, counts };
};
