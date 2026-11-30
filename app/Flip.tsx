"use client";

import { LayoutGroup, motion } from "framer-motion";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  AUDIT_TIERS,
  companies,
  context,
  drawerNotes,
  isWalton,
  money,
  people,
  ROLE,
  sharedName,
  TIER_LABEL,
  WHAT_THEY_MAKE,
  type Person,
  type Src,
} from "@/lib/data";
import everydayJson from "../data/everyday.json";
import {
  dedupeByCompany,
  forbesOrder,
  indexExposure,
  minorityOfNetWorth,
  perEmployee,
  rankDeltas,
  valueOrder,
  vsUsMedian,
} from "@/lib/metrics";

type Everyday = {
  text: string;
  facts: { figure: string; source_type: string; quote: string; url: string; as_of: string; publisher: string }[];
};

type SortKey = "jobs" | "median" | "gdp";
type FilterCat = "all" | "builder" | "heir_or_hired" | "opaque";
type Mode = { view: "forbes" | "value"; sort?: { key: SortKey; dir: 1 | -1 } };

const rows = people.map((p) => ({
  ...p,
  forbesRank: p.forbes.rank,
  heldByOthers: p.value_held_by_others_usd,
  hasCompany: p.company != null,
  auditRank: p.audit?.rank ?? null,
}));
type Row = (typeof rows)[number];

const deltas = rankDeltas(rows);
const rankedTop100Count = rows.filter((r) => r.ranked && r.in_top_100).length;
const rankedAllCount = rows.filter((r) => r.ranked).length;
const heirsTop100Count = rows.filter((r) => r.in_top_100 && r.category === "heir_or_hired").length;
const opaqueTop100Count = rows.filter((r) => r.in_top_100 && r.category === "opaque").length;

const sortVal = (r: Row, k: SortKey) => {
  if (!r.company) return null;
  const c = companies[r.company];
  if (k === "jobs") return c.jobs.value;
  if (k === "median") return c.median_pay_usd?.value ?? null;
  return c.gdp_contribution_usd?.value ?? null;
};

const initials = (n: string) =>
  n
    .replace(/&.*$/, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("");

function SrcLink({ src, children }: { src: Src; children: React.ReactNode }) {
  const t = [src.label, src.as_of && `as of ${src.as_of}`, src.page && `p. ${src.page}`, src.quote && `"${src.quote}"`]
    .filter(Boolean)
    .join(" · ");
  return (
    <a href={src.url} target="_blank" rel="noreferrer" title={t} className="src" onClick={(e) => e.stopPropagation()}>
      {children}
    </a>
  );
}

function Stake({ p }: { p: Person }) {
  const s = p.stake_usd;
  if (!s || p.share_kept_pct == null) return <span className="na">—</span>;
  const pct = `${p.share_kept_pct.toFixed(1)}%`;
  if (isWalton(p.id)) return <span>family {pct}</span>;
  const pre = s.upper_bound ? "≤" : s.estimate ? "~" : "";
  return (
    <span>
      {pre}
      {s.family ? "family " : ""}
      {pct}
    </span>
  );
}

function CopyShareButton({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="copy-btn"
      onClick={(e) => {
        e.stopPropagation();
        const url = `${window.location.origin}/p/${id}`;
        navigator.clipboard?.writeText(url).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        });
      }}
    >
      {copied ? "Copied link ✓" : "Copy share link"}
    </button>
  );
}

export default function Flip({ initialOpen }: { initialOpen?: string }) {
  const [mode, setMode] = useState<Mode>({ view: "value" });
  const [cat, setCat] = useState<FilterCat>("all");
  const [showFeatured, setShowFeatured] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(initialOpen ?? null);
  const [balance, setBalance] = useState(50000);

  useEffect(() => {
    if (!filterOpen) return;
    const onDown = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) setFilterOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFilterOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [filterOpen]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const paramId = new URLSearchParams(window.location.search).get("id");
      const targetId = initialOpen || paramId;
      if (!targetId) return;
      const match = rows.find((r) => r.id === targetId);
      if (!match) return;
      if (!initialOpen) {
        setOpen(match.id);
        if (match.featured) setShowFeatured(true);
      }
      document.getElementById(`row-${match.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    return () => cancelAnimationFrame(id);
  }, [initialOpen]);

  const { ordered, companyCounts } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = rows.filter((r) => {
      if (!showFeatured && r.featured) return false;
      if (cat !== "all" && r.category !== cat) return false;
      if (q) {
        const coName = r.company ? companies[r.company].name.toLowerCase() : "";
        const what = r.company ? (WHAT_THEY_MAKE[r.company] ?? "").toLowerCase() : "";
        const auditTxt = r.audit ? `${r.audit.tag} ${r.audit.origin} ${r.audit.welfare}`.toLowerCase() : "";
        const hit =
          r.name.toLowerCase().includes(q) ||
          coName.includes(q) ||
          what.includes(q) ||
          auditTxt.includes(q) ||
          (r.company ?? "").toLowerCase().includes(q) ||
          r.country.toLowerCase().includes(q) ||
          r.forbes.forbes_source.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    if (mode.sort) {
      const { key, dir } = mode.sort;
      const sorted = [...base]
        .filter((r) => r.company != null)
        .sort((a, b) => {
          const x = sortVal(a, key);
          const y = sortVal(b, key);
          if (x == null && y == null) return a.forbes.rank - b.forbes.rank;
          if (x == null) return 1;
          if (y == null) return -1;
          return (y - x) * dir;
        });
      const { unique, counts } = dedupeByCompany(sorted);
      return { ordered: unique, companyCounts: counts };
    }

    const list = mode.view === "forbes" ? forbesOrder(base) : valueOrder(base);
    return { ordered: list, companyCounts: new Map<string, number>() };
  }, [mode, cat, showFeatured, query]);

  const isValue = mode.view === "value" && !mode.sort;
  const isCompanySort = mode.sort != null;
  const catOptions: [FilterCat, string, string][] = [
    ["all", "All", `All (${showFeatured ? rows.length : 100})`],
    ["builder", "Ranked builders", `Ranked builders (${showFeatured ? rankedAllCount : rankedTop100Count})`],
    ["heir_or_hired", "Heirs, hired & early exit", `Heirs, hired & early exit (${heirsTop100Count})`],
    ["opaque", "Private, finance & crypto", `Private, finance & crypto (${opaqueTop100Count})`],
  ];
  const activeCatShort = catOptions.find(([k]) => k === cat)?.[1] ?? "All";
  const hasActiveFilter = cat !== "all" || !showFeatured;
  const filterBtnLabel = hasActiveFilter
    ? `Filter · ${cat !== "all" ? activeCatShort : "Top 100 only"}${cat !== "all" && !showFeatured ? " (Top 100)" : ""}`
    : "Filter";

  const sortBy = (key: SortKey) =>
    setMode((m) => ({
      view: m.view,
      sort: m.sort?.key === key ? (m.sort.dir === 1 ? { key, dir: -1 } : undefined) : { key, dir: 1 },
    }));
  const arrow = (k: SortKey) => (
    <span className={`sort ${mode.sort?.key === k ? "on" : ""}`} aria-hidden>
      {mode.sort?.key === k ? (mode.sort.dir === 1 ? "↓" : "↑") : "↕"}
    </span>
  );

  return (
    <section aria-label="The list" className="flip">
      <div className="toolbar">
        <div className="toggle" role="tablist">
          <button role="tab" aria-selected={isValue} onClick={() => setMode({ view: "value" })}>
            Ranked by value for others
          </button>
          <button role="tab" aria-selected={mode.view === "forbes" && !mode.sort} onClick={() => setMode({ view: "forbes" })}>
            Forbes net worth order
          </button>
        </div>
        <div className="hints">
          <span>Click any row for filings, taxes, GDP &amp; 401(k)</span>
          <nav>
            <a href="#others">Who are &ldquo;the others&rdquo;?</a> · <a href="#against">Case against</a> · <a href="#method">Method</a>
          </nav>
        </div>
      </div>

      <div className="filter-bar">
        <div className="filter-wrap" ref={filterRef}>
          <button
            type="button"
            className={`filter-btn ${hasActiveFilter ? "on" : ""}`}
            aria-expanded={filterOpen}
            aria-haspopup="true"
            onClick={() => setFilterOpen((v) => !v)}
          >
            {filterBtnLabel} ▾
          </button>
          {filterOpen && (
            <div className="filter-popover" role="menu">
              <div className="filter-group-label">Category</div>
              {catOptions.map(([k, , lbl]) => (
                <button
                  key={k}
                  type="button"
                  role="menuitemradio"
                  aria-checked={cat === k}
                  className={`filter-opt ${cat === k ? "on" : ""}`}
                  onClick={() => {
                    setCat(k);
                    setFilterOpen(false);
                  }}
                >
                  <span>{lbl}</span>
                  {cat === k && <span aria-hidden>✓</span>}
                </button>
              ))}
              <div className="filter-sep" />
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={showFeatured}
                className={`filter-opt ${showFeatured ? "on" : ""}`}
                onClick={() => setShowFeatured((v) => !v)}
                title="Include 6 hand-picked mid-cap founders (Shopify, Netflix, Spotify, Airbnb, Salesforce, Coinbase)"
              >
                <span>+6 featured (incl. Tobi Lütke)</span>
                <span aria-hidden>{showFeatured ? "✓" : ""}</span>
              </button>
              {hasActiveFilter && (
                <>
                  <div className="filter-sep" />
                  <button
                    type="button"
                    className="filter-reset"
                    onClick={() => {
                      setCat("all");
                      setShowFeatured(true);
                      setFilterOpen(false);
                    }}
                  >
                    Reset filters
                  </button>
                </>
              )}
            </div>
          )}
        </div>
        <input
          type="search"
          className="search-box"
          placeholder="Filter person, product, company…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Filter list"
        />
      </div>

      <p className="footnote">
        <sup className="mark">*</sup>Forbes net worth includes assets outside this company; share kept and held by others cover the listed company only.
      </p>
      {isCompanySort && (
        <p className="floor-note">
          Sorted by company metric (1 row per public company — co-founders &amp; family rows grouped).
          {mode.sort?.key === "gdp" && " Floor rows (US firms that don't disclose total payroll) are understated: payroll = jobs × median pay."}
        </p>
      )}

      <div className="grid head" role="row">
        <span>#</span>
        <span>Person · what they built</span>
        <span className="num">Net worth</span>
        <span className="num">Share kept</span>
        <span className="num strong">Held by others</span>
        <button className="num hide-sm" onClick={() => sortBy("jobs")}>
          Jobs{arrow("jobs")}
        </button>
        <button className="num hide-md" onClick={() => sortBy("median")} title="Compared to the $50,980 US all-workers median (BLS May 2025)">
          Median pay{arrow("median")}
        </button>
        <button
          className="num hide-md"
          onClick={() => sortBy("gdp")}
          title="Annual economic output: EBITDA + payroll (floor = jobs × median pay when total payroll isn't disclosed)"
        >
          GDP contrib.{arrow("gdp")}
        </button>
        <span aria-hidden />
      </div>

      <LayoutGroup>
        {ordered.map((r, i) => {
          const c = r.company ? companies[r.company] : null;
          const d = deltas.get(r.id);
          const nw = r.forbes.net_worth_usd;
          const minority = r.stake_usd ? minorityOfNetWorth(r.stake_usd.value, nw) : false;
          const shared = r.shares_company_with.length > 0;
          const rankLabel = mode.sort
            ? i + 1
            : isValue
              ? r.ranked
                ? r.value_rank
                : "–"
              : r.forbes.rank;
          const coGroupCount = r.company && isCompanySort ? companyCounts.get(r.company) ?? 1 : 1;
          const payMult = c?.median_pay_usd ? vsUsMedian(c.median_pay_usd.value, context.us_median_wage.value) : null;

          const prevTier = i > 0 ? ordered[i - 1].audit?.tier ?? null : null;
          const curTier = r.audit?.tier ?? null;
          const showTierHeader = isValue && curTier != null && curTier !== prevTier;

          return (
            <Fragment key={r.id}>
              {showTierHeader && (
                <motion.div layout className="group-label">
                  <span>{AUDIT_TIERS[curTier].title}</span>
                  <span className="group-sub"> — {AUDIT_TIERS[curTier].sub}</span>
                </motion.div>
              )}
              <motion.div
                id={`row-${r.id}`}
                layout="position"
                transition={{ type: "spring", stiffness: 380, damping: 38 }}
                className={`grid row ${open === r.id ? "is-open" : ""} ${!r.ranked && isValue ? "unranked" : ""}`}
                role="row"
                tabIndex={0}
                aria-expanded={open === r.id}
                onClick={() => setOpen(open === r.id ? null : r.id)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setOpen(open === r.id ? null : r.id))}
              >
                <span className="rank">
                  {isValue && !r.ranked && r.audit ? (
                    <>
                      <span>{r.audit.rank}</span>
                      <span className="tier-pill">T{r.audit.tier}</span>
                    </>
                  ) : (
                    <>
                      {rankLabel}
                      {isValue && d != null && d !== 0 && <span className={d > 0 ? "up" : "down"}>{d > 0 ? `▲${d}` : `▼${-d}`}</span>}
                    </>
                  )}
                </span>
                <span className="who">
                  <span className="avatar" aria-hidden>
                    {initials(r.name)}
                  </span>
                  <span>
                    <span className="name">{r.name}</span>
                    <span className="meta">
                      <b>{c ? c.name : r.forbes.forbes_source}</b>
                      {c && WHAT_THEY_MAKE[c.key] && <span className="what-tag">· {WHAT_THEY_MAKE[c.key]}</span>}
                      <span>·</span>
                      <span className={`role role-${r.role}`}>{ROLE[r.role]}</span>
                      {!c && <span className="pill">{r.country}</span>}
                      {r.audit && <span className="pill">{r.audit.tag}</span>}
                      {shared && !isCompanySort && r.company && <span className="pill">shared {sharedName[r.company] ?? c?.name} figure</span>}
                      {coGroupCount > 1 && <span className="pill">+{coGroupCount - 1} in list</span>}
                      {r.featured && <span className="pill">Featured</span>}
                      {r.badge && <span className="pill accent">{r.badge}</span>}
                    </span>
                  </span>
                </span>
                <span className="num">
                  {money(nw)}
                  {c && (r.id === "elon-musk" || minority) && (
                    <sup
                      className="mark"
                      title={`Forbes net worth includes major assets outside ${c.name}; the other columns cover ${c.name} only.`}
                    >
                      *
                    </sup>
                  )}
                </span>
                <span className="num">
                  <Stake p={r} />
                  {r.share_kept_pct != null && (
                    <span className="split" aria-hidden>
                      <i style={{ width: `${Math.max(r.share_kept_pct, 1.5)}%` }} />
                    </span>
                  )}
                </span>
                <span className="num strong">
                  {r.value_held_by_others_usd != null ? money(r.value_held_by_others_usd) : <span className="na">—</span>}
                </span>
                <span className="num hide-sm">
                  {c ? (
                    <>
                      {c.jobs.more_than ? ">" : ""}
                      {c.jobs.value.toLocaleString("en-US")}
                    </>
                  ) : (
                    <span className="na">—</span>
                  )}
                </span>
                <span className="num hide-md">
                  {c ? (
                    c.median_pay_usd ? (
                      <span className="pay-cell">
                        <span>{money(c.median_pay_usd.value)}</span>
                        {payMult != null && <span className="pay-mult">{payMult.toFixed(1)}× US</span>}
                      </span>
                    ) : c.average_pay_usd ? (
                      <span title="Company-reported global average pay (median not disclosed)">~{money(c.average_pay_usd.value)} avg</span>
                    ) : (
                      <span className="na">not disclosed</span>
                    )
                  ) : (
                    <span className="na">—</span>
                  )}
                </span>
                <span className="num hide-md">
                  {c ? (
                    c.gdp_contribution_usd ? (
                      <span className="pay-cell">
                        <span>{money(c.gdp_contribution_usd.value)}</span>
                        <span className="pay-mult">{c.gdp_contribution_usd.method === "floor" ? "floor" : "reported"}</span>
                      </span>
                    ) : (
                      <span className="na">n/a</span>
                    )
                  ) : (
                    <span className="na">—</span>
                  )}
                </span>
                <span className="chev" aria-hidden>
                  ›
                </span>
              </motion.div>
              {open === r.id && (c ? <Detail p={r} balance={balance} setBalance={setBalance} /> : <OpaqueDetail p={r} />)}
            </Fragment>
          );
        })}
      </LayoutGroup>
      {ordered.length === 0 && <p className="table-foot">No matching entries.</p>}
      <p className="table-foot">
        Rows don&apos;t add up: co-founders each show their whole company. ▲▼ count places moved between the two views within the visible list.
        <sup className="mark">*</sup> marks a listed stake under half of Forbes net worth.
      </p>
    </section>
  );
}

function AuditBlock({ p }: { p: Row }) {
  const a = p.audit;
  if (!a) return null;
  return (
    <div className="audit-block">
      <h4>
        Contribution &amp; welfare audit · Tier {a.tier} (#{a.rank} of 63)
      </h4>
      <dl className="fin audit-dl">
        <dt>Where wealth came from</dt>
        <dd>{a.origin}</dd>
        <dt>Jobs, GDP &amp; taxes</dt>
        <dd>{a.footprint}</dd>
        <dt>Welfare &amp; philanthropy</dt>
        <dd>
          {a.welfare}{" "}
          <SrcLink src={a.src}>({a.src.label})</SrcLink>
        </dd>
      </dl>
    </div>
  );
}

function OpaqueDetail({ p }: { p: Row }) {
  return (
    <motion.div className="detail detail-opaque" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
      <div className="d-col">
        <div className="drawer-top">
          <h4>Why {p.name} is outside public-equity math</h4>
          <CopyShareButton id={p.id} />
        </div>
        <p className="note">{p.reason}</p>
        <AuditBlock p={p} />
        <p className="small">
          Forbes ranks #{p.forbes.rank} globally at {money(p.forbes.net_worth_usd)} ({p.forbes.forbes_source} · {p.country}).{" "}
          <a href={p.forbes.url} target="_blank" rel="noreferrer" className="src">
            Forbes profile
          </a>
          .
        </p>
      </div>
    </motion.div>
  );
}

function Detail({ p, balance, setBalance }: { p: Row; balance: number; setBalance: (n: number) => void }) {
  const c = companies[p.company!];
  const kept = p.share_kept_pct!;
  const instRaw = c.institutional_pct?.value ?? null;
  const instFits = instRaw != null && kept + instRaw <= 99.5;
  const inst = instFits ? instRaw : null;
  const rest = 100 - kept - (inst ?? 0);

  const exp = indexExposure(balance, c.sp500_weight_pct?.value ?? null);
  const v = deltas.get(p.id);
  const usMedian = context.us_median_wage.value;
  const ratio = vsUsMedian(c.median_pay_usd?.value ?? null, usMedian);
  const sbcPer = perEmployee(c.stock_based_comp_usd?.value ?? null, c.jobs.value);
  const everyday = (everydayJson as Record<string, Everyday>)[p.company!];
  const economy: [string, { value: number; src: Src } | null | undefined, string?][] = [
    ["CapEx", c.capex_usd, "physical investment"],
    ["R&D", c.rd_usd],
    ["Cash taxes paid", c.cash_taxes_paid_usd],
  ];

  return (
    <motion.div className="detail" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
      {everyday && (
        <div className="everyday">
          <div className="drawer-top">
            <h4>In everyday life</h4>
            <CopyShareButton id={p.id} />
          </div>
          <p>{everyday.text}</p>
          <ul>
            {everyday.facts.map((f) => (
              <li key={f.url + f.figure}>
                <SrcLink src={{ label: f.publisher, url: f.url, as_of: f.as_of, quote: f.quote }}>{f.figure}</SrcLink>
                <span className={`badge b-${f.source_type.split(" ")[0].toLowerCase()}`}>{f.source_type}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {p.audit && <AuditBlock p={p} />}
      <div className="d-col">
        <h4>Who owns the rest of {c.name}</h4>
        <div className="bar" aria-label="ownership split">
          <span style={{ width: `${kept}%` }} className="b-kept" />
          {inst != null && <span style={{ width: `${inst}%` }} className="b-inst" />}
          <span style={{ width: `${rest}%` }} className="b-rest" />
        </div>
        <ul className="legend">
          <li>
            <i className="b-kept" />
            {isWalton(p.id) || p.stake_usd!.family ? "Family" : p.name.split(" ")[0]} {kept.toFixed(1)}%{" "}
            {!isWalton(p.id) && <SrcLink src={p.stake_usd!.src}>({money(p.stake_usd!.value)})</SrcLink>}
            {isWalton(p.id) && <SrcLink src={p.stake_usd!.src}>(source)</SrcLink>}
            {p.stake_usd!.src.also && (
              <>
                {" "}
                <SrcLink src={{ label: `${p.name} Form 4`, url: p.stake_usd!.src.also, as_of: p.stake_usd!.src.as_of }}>
                  (Form 4)
                </SrcLink>
              </>
            )}
          </li>
          {inst != null && c.institutional_pct && (
            <li>
              <i className="b-inst" />
              Institutions {inst.toFixed(0)}% <SrcLink src={c.institutional_pct.src}>(source)</SrcLink>
            </li>
          )}
          <li>
            <i className="b-rest" />
            {inst != null ? "Everyone else" : "Held by others"} {rest.toFixed(0)}%
          </li>
        </ul>
        {!instFits && instRaw != null && c.institutional_pct && (
          <p className="small">
            Yahoo Finance reports <SrcLink src={c.institutional_pct.src}>{instRaw.toFixed(1)}%</SrcLink> institutional ownership of the public share
            class; dual-class totals aren&apos;t directly additive, so institutions are not split out above.
          </p>
        )}
        {p.stake_usd!.note && <p className="small">{p.stake_usd!.note}</p>}
        {drawerNotes[p.id] && <p className="note">{drawerNotes[p.id]}</p>}
        {p.ranked && v != null && (
          <p className="small">
            Forbes #{p.forbes.rank} worldwide → #{p.value_rank} of {rankedAllCount} ranked here by value held by others.
          </p>
        )}
        {p.note && <p className="small">{p.note}</p>}
        {c.cofounders.length > 1 && <p className="small">Co-founders: {c.cofounders.join(", ")}.</p>}
      </div>

      <div className="d-col">
        <h4>
          Company footprint <span className="fy">FY ending {c.fiscal_year_end}</span>{" "}
          <span className={`badge tier-${c.source_tier}`}>{TIER_LABEL[c.source_tier]}</span>
        </h4>
        <p className="fin-head">Workforce</p>
        <dl className="fin">
          <dt>Jobs</dt>
          <dd>
            <SrcLink src={c.jobs.src}>
              {c.jobs.more_than ? ">" : ""}
              {c.jobs.value.toLocaleString("en-US")}
            </SrcLink>{" "}
            <span className="small">{c.jobs.basis}</span>
          </dd>
          {c.median_pay_usd ? (
            <>
              <dt>Median pay</dt>
              <dd>
                <SrcLink src={c.median_pay_usd.src}>{money(c.median_pay_usd.value)}</SrcLink>
                {ratio != null && (
                  <span className="bench" title={`BLS all-workers median, ${context.us_median_wage.period}: $${usMedian.toLocaleString("en-US")}`}>
                    {" "}
                    {ratio.toFixed(1)}× US median
                  </span>
                )}
              </dd>
            </>
          ) : c.average_pay_usd ? (
            <>
              <dt>Avg. pay</dt>
              <dd>
                <SrcLink src={c.average_pay_usd.src}>{money(c.average_pay_usd.value)}</SrcLink>{" "}
                <span className="small">global average (median not disclosed)</span>
              </dd>
            </>
          ) : (
            <>
              <dt>Median pay</dt>
              <dd>
                <span className="na">not disclosed</span>
              </dd>
            </>
          )}
          <dt>Est. payroll</dt>
          <dd>
            {c.payroll_usd ? <SrcLink src={c.payroll_usd.src}>{money(c.payroll_usd.value)}</SrcLink> : <span className="na">n/a</span>}{" "}
            {c.payroll_usd && <span className="small">{c.payroll_usd.method === "floor" ? "at least: jobs × median pay" : "reported"}</span>}
          </dd>
          <dt>Stock-based comp</dt>
          <dd>
            {c.stock_based_comp_usd ? (
              <>
                <SrcLink src={c.stock_based_comp_usd.src}>{money(c.stock_based_comp_usd.value)}</SrcLink> / yr
                {sbcPer != null && <span className="small"> · ~${Math.round(sbcPer / 1000).toLocaleString("en-US")}k per employee</span>}
              </>
            ) : (
              <span className="na">not reported</span>
            )}
          </dd>
        </dl>
        <p className="fin-head">Real economy</p>
        <dl className="fin">
          <dt>GDP contrib.</dt>
          <dd>
            {c.gdp_contribution_usd ? (
              <>
                {money(c.gdp_contribution_usd.value)}{" "}
                <span className="small">EBITDA + payroll, {c.gdp_contribution_usd.method}</span>
              </>
            ) : (
              <span className="na">n/a</span>
            )}
          </dd>
          {economy.map(([k, n, hint]) => (
            <Fragment key={k}>
              <dt>{k}</dt>
              <dd>
                {n ? <SrcLink src={n.src}>{money(n.value)}</SrcLink> : <span className="na">not reported</span>}{" "}
                {n && hint && <span className="small">{hint}</span>}
              </dd>
            </Fragment>
          ))}
          <dt>Dividends paid</dt>
          <dd>
            {c.dividends_paid_usd ? (
              <SrcLink src={c.dividends_paid_usd.src}>
                {c.dividends_paid_usd.value === 0 ? "$0 · reinvested" : money(c.dividends_paid_usd.value)}
              </SrcLink>
            ) : (
              <span className="na">n/a</span>
            )}
          </dd>
        </dl>
        {c.notes.map((n) => (
          <p key={n} className="small">
            {n}
          </p>
        ))}
      </div>

      <div className="d-col">
        <h4>In your 401(k)</h4>
        {exp != null && c.sp500_weight_pct ? (
          <>
            <label className="small">
              If your 401(k) holds an S&amp;P 500 index fund with $
              <input
                type="number"
                min={0}
                step={1000}
                value={balance}
                onChange={(e) => setBalance(Math.max(0, Number(e.target.value) || 0))}
              />
            </label>
            <p className="big">{money(exp)}</p>
            <p className="small">
              of it is {c.name} ({c.sp500_weight_pct.value.toFixed(2)}% of the index, <SrcLink src={c.sp500_weight_pct.src}>SPY holdings</SrcLink>).
            </p>
          </>
        ) : (
          <p className="small">{c.name} is not in the S&amp;P 500.</p>
        )}
        <p className="small">But most stock is held by few: the top 1% of US households hold 50.9% of it, the bottom 90% hold 12.0%.</p>
      </div>
    </motion.div>
  );
}
