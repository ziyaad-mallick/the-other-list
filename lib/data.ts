import peopleJson from "../data/people.json";
import companiesJson from "../data/companies.json";
import metaJson from "../data/meta.json";
import contextJson from "../data/context.json";

export type Src = {
  label: string;
  url: string;
  as_of?: string | null;
  page?: number | string;
  quote?: string;
  also?: string;
};
export type Num = { value: number; src: Src } | null;

export type Audit = {
  tier: number;
  tier_label: string;
  rank: number;
  tag: string;
  origin: string;
  footprint: string;
  welfare: string;
  src: Src;
};

export type Person = {
  id: string;
  name: string;
  company: string | null;
  role: string;
  category: "builder" | "heir_or_hired" | "opaque";
  in_top_100: boolean;
  country: string;
  ranked: boolean;
  featured: boolean;
  badge?: string | null;
  note?: string | null;
  reason?: string | null;
  forbes: { rank: number; net_worth_usd: number; forbes_source: string; country?: string; self_made?: boolean | null; as_of: string; url: string };
  stake_usd: {
    value: number;
    src: Src;
    shares?: Record<string, number> | null;
    pct_basis?: number | null;
    estimate: boolean;
    upper_bound: boolean;
    family: boolean;
    note?: string | null;
  } | null;
  share_kept_pct: number | null;
  value_held_by_others_usd: number | null;
  shares_company_with: string[];
  value_rank?: number;
  forbes_order: number;
  audit?: Audit | null;
};

export type Company = {
  key: string;
  name: string;
  ticker: string;
  source_tier: "sec_filing" | "annual_report" | "market_data";
  cofounders: string[];
  financial_holding: boolean;
  notes: string[];
  market_cap_usd: { value: number; src: Src };
  institutional_pct: Num;
  sp500_weight_pct: Num;
  fiscal_year_end: string;
  reporting_currency: string;
  revenue_usd: Num;
  operating_income_usd: Num;
  d_and_a_usd: Num;
  cash_taxes_paid_usd: Num;
  rd_usd: Num;
  jobs: { value: number; src: Src; basis: string; more_than: boolean };
  median_pay_usd: Num;
  average_pay_usd?: Num;
  payroll_usd: { value: number; src: Src; method: string } | null;
  stock_based_comp_usd: Num;
  capex_usd: Num;
  dividends_paid_usd: Num;
  ebitda_usd: Num;
  gdp_contribution_usd: { value: number; method: string } | null;
};

export const people = peopleJson as Person[];
export const companies = companiesJson as unknown as Record<string, Company>;
export const meta = metaJson;
export const context = contextJson;

export const ROLE: Record<string, string> = {
  founder: "Founder",
  cofounder: "Co-founder",
  acquirer: "Built by acquisition",
  scaled: "Inherited & scaled",
  heir: "Heir",
  hired: "Hired CEO",
  spouse: "Divorce settlement",
  early_exit: "Early exit (inactive)",
  private: "Private empire",
  private_heir: "Private heir",
  hedge_fund: "Hedge fund / trading",
  crypto: "Crypto / private",
  sanctioned: "Sanctioned / restricted",
  conglomerate: "Multi-entity group",
};

export const AUDIT_TIERS: Record<number, { title: string; sub: string }> = {
  1: { title: "Tier 1 · Private & operator builders", sub: "Built or scaled major real-economy firms, vaccines, AI labs, shipping, or retail employers (outside standalone public-equity math)." },
  2: { title: "Tier 2 · Major philanthropic redistribution", sub: "Non-founders deploying billions directly into frontline nonprofits, health, and basic science." },
  3: { title: "Tier 3 · Public & private heirs (incl. early exit)", sub: "Inherited or early-exit fortunes ordered by operating footprint, taxes paid, and documented giving." },
  4: { title: "Tier 4 · Hedge funds, trading & crypto", sub: "Financial trading and crypto fortunes ordered by documented philanthropy and governance." },
  5: { title: "Tier 5 · Sanctioned / post-Soviet resource fortunes", sub: "1990s state-privatisation commodity fortunes with Western sanctions or restricted disclosures." },
};

export const WHAT_THEY_MAKE: Record<string, string> = {
  TSLA: "EVs & grid batteries",
  AMZN: "Shopping, Prime & AWS",
  GOOGL: "Search, YouTube & Android",
  META: "WhatsApp, Instagram & FB",
  DELL: "PCs & data-center servers",
  BRK: "GEICO, BNSF rail & power",
  MSFT: "Windows, Office & Azure",
  WMT: "Groceries & pharmacy",
  ITX: "Zara & high-street fashion",
  ORCL: "Databases & hospital EHRs",
  NVDA: "AI & gaming GPUs",
  AMX: "Latin America telecom",
  MC: "Luxury goods & Sephora",
  OR: "Skincare & haircare",
  SPOT: "Music & podcasts",
  ABNB: "Home-stay rentals",
  SHOP: "Online shop checkout",
  CRM: "Sales & support CRM",
  COIN: "Crypto exchange & custody",
  NFLX: "Global video streaming",
  IBKR: "Online brokerage accounts",
  BX: "Alternative asset manager",
  HCA: "179 US acute-care hospitals",
  NTES: "Games & Cloud Music",
  ANET: "AI data-center switches",
  PLTR: "Defense & enterprise AI",
  LVS: "Singapore & Macao resorts",
  PDD: "Pinduoduo & Temu",
  AVGO: "AI chips & VMware",
  UI: "UniFi Wi-Fi & networking",
  MT: "41M tonnes steel/yr",
  FOXA: "FOX TV, Sports & Tubi",
  NKE: "Running shoes & apparel",
  "9983.T": "Uniqlo clothing stores",
  "9633.HK": "Bottled water & tea",
  "0001.HK": "Ports, telecom & retail",
  "0700.HK": "WeChat, payments & games",
  "000333.SZ": "Home appliances & HVAC",
  "9984.T": "Telecom, Arm & tech funds",
  "300750.SZ": "EV & grid batteries",
  "HCLTECH.NS": "Global IT & cloud services",
  "688256.SS": "Chinese AI chips",
  "SUNPHARMA.NS": "Prescription medicines",
  "600346.SS": "Refining & petrochemicals",
  "RELIANCE.NS": "Jio 5G, retail & refining",
  "GMEXICOB.MX": "Copper mining & rail",
  "JINDALSTEL.NS": "Structural steel & power",
  "ANTO.L": "Chilean copper mining",
  "005930.KS": "Galaxy phones & memory",
};

export const formatRatio = (r: number | null, upperBound = false) => {
  if (r == null) return "—";
  const prefix = upperBound ? "≥" : "";
  if (r >= 10) return `${prefix}$${Math.round(r).toLocaleString("en-US")}`;
  if (r >= 1) return `${prefix}$${r.toFixed(1)}`;
  return `${prefix}$${r.toFixed(2)}`;
};

export const TIER_LABEL: Record<Company["source_tier"], string> = {
  sec_filing: "SEC filing",
  annual_report: "Annual report",
  market_data: "Market data",
};

export const money = (v: number | null | undefined, digits = 1) => {
  if (v == null) return "n/a";
  const a = Math.abs(v);
  if (a >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (a >= 1e9) return `$${(v / 1e9).toFixed(a >= 1e11 ? 0 : digits)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(0)}M`;
  return `$${Math.round(v).toLocaleString("en-US")}`;
};

export const sharedName: Record<string, string> = {
  GOOGL: "Alphabet",
  MSFT: "Microsoft",
  WMT: "Walmart",
  META: "Meta",
  AMZN: "Amazon",
};

const WALTON =
  "The Walton family's holding is pooled in the proxy: 44.3% of Walmart, worth ~$468B at the snapshot. That is more than any individual Walton's net worth, so the table shows the family percentage only across all five Walton rows.";

/** Hand-written notes for the detail panel. */
export const drawerNotes: Record<string, string> = {
  "bill-gates":
    "After decades of selling and giving shares away, Forbes puts his Microsoft stake at under 1% (see source), so his slice is small and the remainder is huge. Microsoft's value today also reflects the Ballmer and Nadella eras. The formula is not bent for him: this row is Microsoft's value held by others, not a claim that Gates built all of it.",
  "michael-dell":
    "Dell's $79B+ stake in Dell Technologies is under half of his Forbes net worth: the rest comes largely from Broadcom shares received in the 2023 VMware sale and his private DFO Management holdings.",
  "rob-walton": WALTON,
  "jim-walton": WALTON,
  "alice-walton": WALTON,
  "lukas-walton": WALTON,
  "christy-walton": WALTON,
  "jensen-huang":
    "Stake from his Form 4 of 16 Sep 2026, valued at the snapshot close. Forbes prices its net worth on its own schedule and counts other assets, so the two can differ by a few percent.",
  "jeff-bezos": "Stake from his Form 4 of 12 Nov 2026, valued at the snapshot close.",
  "tobi-lutke":
    "Shopify discloses neither total payroll nor median pay, so GDP contribution is n/a. Its operating profit, cash taxes and research spend are below.",
  "warren-buffett":
    "Berkshire's reported income mixes insurance underwriting and investment gains with its operating businesses, so EBITDA and GDP contribution are omitted rather than estimated.",
};

export const isWalton = (id: string) => id.endsWith("-walton");
