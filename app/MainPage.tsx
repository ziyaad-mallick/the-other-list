import Flip from "./Flip";
import Portfolio401k from "./Portfolio401k";
import { companies, context, meta, money, people } from "@/lib/data";
import { builtTotals, sp500CombinedWeight, top100Anatomy } from "@/lib/metrics";

const REPO = "https://github.com/ziyaad-mallick/the-other-list";
const YT = (t: number) => `${context.episode.url}&t=${t}s`;
const q = Object.fromEntries(context.episode.quotes.map((x) => [x.t, x]));
const o = context.ownership;
const nv = context.nvidia;

const top100 = people.filter((p) => p.in_top_100);
const t = builtTotals(
  top100.map((p) => ({ ranked: p.ranked, company: p.company, stake: p.stake_usd?.value ?? null })),
  (k) => ({
    cap: companies[k].market_cap_usd.value,
    jobs: companies[k].jobs.value,
    taxes: companies[k].cash_taxes_paid_usd?.value ?? 0,
    capex: companies[k].capex_usd?.value ?? 0,
    rd: companies[k].rd_usd?.value ?? 0,
  }),
);
const anatomy = top100Anatomy(
  people.map((p) => ({ in_top_100: p.in_top_100, category: p.category, netWorth: p.forbes.net_worth_usd })),
);

const rankedSp500Weight = sp500CombinedWeight(
  top100.filter((p) => p.ranked),
  (k) => companies[k].sp500_weight_pct?.value ?? null,
);
const allTop100Sp500Weight = sp500CombinedWeight(top100, (k) => companies[k].sp500_weight_pct?.value ?? null);
const top100Sp500Count = new Set(
  top100.map((p) => p.company).filter((k): k is string => k != null && companies[k].sp500_weight_pct != null),
).size;

const meta_ = companies.META;
const metaFloor = meta_.jobs.value * (meta_.median_pay_usd?.value ?? 0);

function A({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

export default function MainPage({ initialOpen }: { initialOpen?: string }) {
  const bPct = (anatomy.builders / anatomy.total) * 100;
  const hPct = (anatomy.heirsAndHired / anatomy.total) * 100;
  const oPct = (anatomy.opaque / anatomy.total) * 100;
  const pctW = (w: number) => `${Math.round((w / anatomy.totalWealth) * 100)}%`;
  const ratioAll = (t.others / t.kept).toFixed(1);
  const jobsPctUs = ((t.jobs / context.us_median_wage.workers) * 100).toFixed(1);
  const taxPctUs = Math.round((t.taxes / context.us_corp_tax_fy2025.value) * 100);

  return (
    <main>
      <header className="hero">
        <div className="hero-top">
          <div>
            <h1>Forbes, Flipped</h1>
            <p className="subtitle">What the world&apos;s 100 richest people actually built — and who owns the rest.</p>
          </div>
          <p className="byline">
            Snapshot {meta.snapshot_date} · <A href={REPO}>Open data &amp; pipeline</A>
          </p>
        </div>

        <ul className="hero-points">
          <li>
            <b>Built from the podcast prompt:</b> inspired by{" "}
            <A href={YT(1016)}>David Senra&apos;s episode with Tobi Lütke</A>, reaffirming{" "}
            <A href={context.bezos_dealbook.src.url}>Jeff Bezos&apos;s vision</A> of ranking billionaires by the wealth created for others — not what they kept.
          </li>
          <li>
            <b>Real Top-100 audit:</b> separates the {anatomy.builders} public-company builders from the{" "}
            {anatomy.heirsAndHired} heirs, ex-spouses, hired execs &amp; early exits and {anatomy.opaque} private, hedge-fund, crypto &amp; opaque fortunes.
          </li>
          <li>
            <b>Plain receipts, no glazing:</b> shows jobs, median pay vs. a typical American worker, taxes, and everyday products alongside the strongest case against.
          </li>
        </ul>

        <div className="thesis" aria-label="Headline totals over ranked Top-100 builders">
          <div className="stat big-stat">
            <b>{money(t.others)}</b>
            <span>held by others (~${ratioAll} per $1 kept; top 1% hold 50.9% of US stock)</span>
          </div>
          <div className="stat">
            <b>{Math.round(t.keptPct)}%</b>
            <span>kept by {t.people} ranked Top-100 builders ({money(t.kept)})</span>
          </div>
          <div className="stat">
            <b>{(Math.floor(t.jobs / 1e5) / 10).toFixed(1)}M+</b>
            <span>jobs (equal to ~{jobsPctUs}% of the US workforce)</span>
          </div>
          <div className="stat">
            <b>{money(t.taxes)}</b>
            <span>global cash taxes/yr (~{taxPctUs}% of FY25 US federal corp. tax) · {money(t.capexAndRd)} CapEx &amp; R&amp;D</span>
          </div>
        </div>

        <div className="context-strip">
          <div className="anatomy" aria-label="Anatomy of the Forbes Top 100">
            <div className="anatomy-head">
              <span>Anatomy of the Forbes Top 100 ({money(anatomy.totalWealth)} net worth)</span>
              <span className="anatomy-sub">Only {anatomy.builders} of 100 are ranked public builders</span>
            </div>
            <div
              className="anatomy-bar"
              role="img"
              aria-label={`${anatomy.builders} public builders, ${anatomy.heirsAndHired} heirs, hired or early exit, ${anatomy.opaque} private, finance or opaque`}
            >
              <span className="ab-build" style={{ width: `${bPct}%` }} />
              <span className="ab-heir" style={{ width: `${hPct}%` }} />
              <span className="ab-opaque" style={{ width: `${oPct}%` }} />
            </div>
            <div className="anatomy-legend">
              <span><i className="ab-build" /><b>{anatomy.builders}</b> Builders ({pctW(anatomy.buildersWealth)})</span>
              <span><i className="ab-heir" /><b>{anatomy.heirsAndHired}</b> Heirs, hired &amp; early exit ({pctW(anatomy.heirsWealth)})</span>
              <span><i className="ab-opaque" /><b>{anatomy.opaque}</b> Private, funds &amp; crypto ({pctW(anatomy.opaqueWealth)})</span>
            </div>
          </div>

          <Portfolio401k
            rankedWeightPct={rankedSp500Weight}
            allTop100WeightPct={allTop100Sp500Weight}
            sp500Count={top100Sp500Count}
          />
        </div>
      </header>

      <Flip initialOpen={initialOpen} />

      <section className="prose" id="others">
        <h2>Who are &ldquo;the others&rdquo;?</h2>
        <p>
          Most American adults own some stock: <A href={o.gallup.src.url}>62% in Gallup&apos;s 2025 poll</A>, falling to 28% in
          households under $50,000 a year. But ownership is concentrated. In the{" "}
          <A href={o.fed_dfa.src.url}>Federal Reserve&apos;s accounts for {o.fed_dfa.quarter}</A>, the top 1% of households by wealth
          held {o.fed_dfa.top_1_pct}% of all corporate equities and mutual fund shares; the bottom 90% held {o.fed_dfa.bottom_90_pct}%.
          The <A href={o.scf_2025.src.url}>Fed&apos;s 2025 family survey</A> found {o.scf_2025.bottom_half_income_pct}% of
          bottom-half families held any stock, against {o.scf_2025.top_decile_pct}% of the top decile. Both facts are true at once:
          the others are many people, and they hold very unequal amounts.
        </p>
      </section>

      <div className="cases">
        <section className="prose case">
          <h2>The case for counting this way</h2>
          <p>
            Bezos put the arithmetic plainly in 2024: <q>{context.bezos_dealbook.quote}…</q>{" "}
            (<A href={context.bezos_dealbook.src.url}>Fortune</A>). Senra retold it on his show:{" "}
            <q>{q[1016].text}</q> (<A href={YT(1016)}>16:56</A>). Then: <q>{q[1037].text}</q> (<A href={YT(1037)}>17:17</A>).
          </p>
          <p>
            Lütke agreed and asked the question the usual list skips: <q>{q[1040].text}</q> (<A href={YT(1040)}>17:20</A>). He did
            not wave away the other side: <q>{q[1057].text}</q> (<A href={YT(1057)}>17:37</A>).
          </p>
          <p>
            Markets put a price on founders, too. Jensen Huang resigned as Nvidia CEO on 12 Nov and was reinstated on 23 Nov, after
            the board received input from senior levels of the US government; the shares rose {nv.share_move_pct}% that day, a gain
            CNBC put at {nv.market_value_wording}. Investigations by a board committee, the California Department of Justice, a reported
            SEC inquiry, and Congress remain open (<A href={nv.srcs[1].url}>CNBC</A>, <A href={nv.srcs[2].url}>NBC</A>,{" "}
            <A href={nv.srcs[3].url}>Nvidia</A>). That is the market&apos;s own estimate, not ours.
          </p>
        </section>

        <section className="prose case" id="against">
          <h2>The case against</h2>
          <ul>
            <li>
              <b>Market value is not social value.</b> A share price counts expected profit, including profit from market power. A
              US court found in 2024 that <q>Google is a monopolist, and it has acted as one to maintain its monopoly</q>{" "}
              (<A href="https://www.npr.org/2024/08/05/nx-s1-5064624/google-justice-department-antitrust-search">NPR</A>). Some of
              Alphabet&apos;s value is that. Prices also leave out costs a company pushes onto others.
            </li>
            <li>
              <b>The others are mostly the already wealthy.</b> The top 1% hold {o.fed_dfa.top_1_pct}% of stock; the bottom half
              hold {o.fed_dfa.bottom_50_pct}% (<A href={o.fed_dfa.src.url}>Fed</A>). Among households under $50,000 a year, only{" "}
              {o.gallup.under_50k_pct}% own stock (<A href={o.gallup.src.url}>Gallup</A>).
            </li>
            <li>
              <b>Many people built it.</b> Lütke says so himself: <q>{q[792].text}</q> (<A href={YT(792)}>13:12</A>). Walmart&apos;s
              median worker earned ${companies.WMT.median_pay_usd!.value.toLocaleString("en-US")} last year{" "}
              (<A href={companies.WMT.median_pay_usd!.src.url}>proxy</A>); 2.1 million workers built that value, not one stake.
            </li>
            <li>
              <b>Mood moves the number.</b> Nvidia added {nv.market_value_wording} in a day on a CEO&apos;s return (<A href={nv.srcs[1].url}>CNBC</A>).
            </li>
            <li>
              <b>Most of the Top 100 aren&apos;t public builders.</b> {anatomy.heirsAndHired} of the 100 inherited, divorced into, left early,
              or were hired into wealth; {anatomy.opaque} sit in private firms, hedge funds, crypto issuers, or restricted conglomerates.
            </li>
          </ul>
        </section>
      </div>

      <section className="prose method" id="method">
        <h2>Method</h2>
        <ul>
          <li><b>Scope:</b> Forbes Real-Time Top 100 as of {meta.forbes_as_of}, plus six hand-picked mid-cap founders (labelled <i>Featured</i>, outside Top-100 totals).</li>
          <li><b>Value held by others</b> = market cap − the person&apos;s stake. <b>Per $1 kept</b> = value held by others ÷ stake.</li>
          <li><b>Stakes</b> come from the latest SEC proxy, Form 4, 20-F, or European annual report where available, and from conservative Forbes / Yahoo Finance estimates for non-SEC or retired founders (marked ~ or ≤). For Up-C companies (Interactive Brokers, Blackstone), market cap includes both public shares and exchangeable partnership/LLC units.</li>
          <li><b>No credit splitting.</b> Co-founders each show their whole company, so rows don&apos;t add up. The number is the company&apos;s, not a claim that one person built it alone.</li>
          <li><b>Ranked vs. 5-tier audit:</b> The {anatomy.builders} Top-100 founders, co-founders, acquisition-builders, and major operating scalers (like Mukesh Ambani) of a standalone public company are ranked purely by public-equity value held by others. The remaining {anatomy.heirsAndHired + anatomy.opaque} (retired executives, private builders, philanthropic redistributors, heirs, hedge funds, crypto issuers, and post-Soviet commodity fortunes) are ranked separately across 5 transparent tiers by origin of wealth, real-world jobs/taxes/GDP footprint, and verified welfare/philanthropy spending.</li>
          <li><b>Jobs, pay &amp; benchmarks:</b> Headcount is from the latest annual filing or profile; median pay is from US Item 402(u) pay-ratio disclosures, shown next to the BLS May 2025 US all-workers median of ${context.us_median_wage.value.toLocaleString("en-US")} (<A href={context.us_median_wage.src.url}>${context.us_median_wage.hourly}/hr × 2,080h</A> across {(context.us_median_wage.workers / 1e6).toFixed(1)}M workers). Global cash taxes are compared against <A href={context.us_corp_tax_fy2025.src.url}>CBO&apos;s FY2025 US federal corporate tax total ($452B)</A> only as a sense of scale — company totals include non-US taxes too.</li>
          <li><b>GDP contribution (in each drawer)</b> = EBITDA + payroll. Where companies don&apos;t disclose total payroll, payroll is jobs × median pay, a strict floor (e.g. Meta reports <A href={meta_.payroll_usd!.src.url}>{`$${(meta_.payroll_usd!.value / 1e9).toFixed(1)}B`}</A> in employee compensation vs. a ${(metaFloor / 1e9).toFixed(1)}B floor). Financial holdings (Berkshire, Blackstone, Interactive Brokers, SoftBank) omit EBITDA.</li>
          <li>Every number links to its source. Pipeline, data and tests are on <A href={REPO}>GitHub</A>.</li>
        </ul>
      </section>
      <footer>Forbes net worths are Forbes&apos;s real-time figures as of {meta.forbes_as_of}. Not investment advice.</footer>
    </main>
  );
}
