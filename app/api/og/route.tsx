import { ImageResponse } from "next/og";
import { companies, money, people, ROLE } from "@/lib/data";
import { builtTotals, top100Anatomy } from "@/lib/metrics";

const top100 = people.filter((p) => p.in_top_100);
const totals = builtTotals(
  top100.map((p) => ({ ranked: p.ranked, company: p.company, stake: p.stake_usd?.value ?? null })),
  (k) => ({ cap: companies[k].market_cap_usd.value, jobs: companies[k].jobs.value }),
);
const anatomy = top100Anatomy(
  people.map((p) => ({ in_top_100: p.in_top_100, category: p.category, netWorth: p.forbes.net_worth_usd })),
);

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  const p = people.find((x) => x.id === id);
  const co = p?.company ? companies[p.company] : null;
  const ink = "#1b1a17";
  const paper = "#f7f4ee";
  const muted = "#6b665c";
  const rule = "#ddd6c8";

  const body =
    p && co ? (
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ fontSize: 22, color: muted, display: "flex" }}>
          {`Forbes #${p.forbes.rank}${p.ranked && p.value_rank ? ` → #${p.value_rank} by value for others` : " · Not ranked"}`}
        </div>
        <div style={{ fontSize: 64, fontWeight: 700, display: "flex" }}>{p.name}</div>
        <div style={{ fontSize: 28, color: muted, display: "flex" }}>{`${co.name} · ${ROLE[p.role] ?? p.role}`}</div>
        <div style={{ display: "flex", gap: 56, marginTop: 24, borderTop: `2px solid ${ink}`, paddingTop: 24 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 22, color: muted, display: "flex" }}>Share kept</div>
            <div style={{ fontSize: 52, fontWeight: 700, display: "flex" }}>{`${(p.share_kept_pct ?? 0).toFixed(1)}%`}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 22, color: muted, display: "flex" }}>Held by others</div>
            <div style={{ fontSize: 52, fontWeight: 700, display: "flex" }}>{money(p.value_held_by_others_usd)}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 22, color: muted, display: "flex" }}>Jobs</div>
            <div style={{ fontSize: 52, fontWeight: 700, display: "flex" }}>{co.jobs.value.toLocaleString("en-US")}</div>
          </div>
        </div>
      </div>
    ) : p ? (
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ fontSize: 22, color: muted, display: "flex" }}>{`Forbes #${p.forbes.rank} · ${ROLE[p.role] ?? p.role}`}</div>
        <div style={{ fontSize: 64, fontWeight: 700, display: "flex" }}>{p.name}</div>
        <div style={{ fontSize: 44, fontWeight: 700, display: "flex" }}>{money(p.forbes.net_worth_usd)}</div>
        <div style={{ fontSize: 26, color: muted, display: "flex", marginTop: 12 }}>
          {p.reason ?? "Unranked: no single public operating company."}
        </div>
      </div>
    ) : (
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 68, fontWeight: 700, display: "flex" }}>Forbes, Flipped</div>
          <div style={{ fontSize: 28, color: muted, display: "flex" }}>
            What the world&apos;s 100 richest people actually built — and who owns the rest.
          </div>
        </div>
        <div style={{ display: "flex", gap: 52, borderTop: `2px solid ${ink}`, borderBottom: `1px solid ${rule}`, padding: "22px 0" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 54, fontWeight: 700, display: "flex" }}>{money(totals.others)}</div>
            <div style={{ fontSize: 20, color: muted, display: "flex" }}>held by other shareholders</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 54, fontWeight: 700, display: "flex" }}>{`${Math.round(totals.keptPct)}%`}</div>
            <div style={{ fontSize: 20, color: muted, display: "flex" }}>{`kept by ${totals.people} Top-100 builders`}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 54, fontWeight: 700, display: "flex" }}>{`${(Math.floor(totals.jobs / 1e5) / 10).toFixed(1)}M+`}</div>
            <div style={{ fontSize: 20, color: muted, display: "flex" }}>workers employed</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", height: 14, width: "100%", border: `1px solid ${ink}` }}>
            <div style={{ width: `${anatomy.builders}%`, height: "100%", background: ink, display: "flex" }} />
            <div style={{ width: `${anatomy.heirsAndHired}%`, height: "100%", background: "#9b9381", display: "flex" }} />
            <div style={{ width: `${anatomy.opaque}%`, height: "100%", background: paper, display: "flex" }} />
          </div>
          <div style={{ display: "flex", gap: 28, fontSize: 20, color: muted }}>
            <div style={{ display: "flex" }}>{`${anatomy.builders} Public builders`}</div>
            <div style={{ display: "flex" }}>{`${anatomy.heirsAndHired} Heirs, hired & early exit`}</div>
            <div style={{ display: "flex" }}>{`${anatomy.opaque} Private, finance & crypto`}</div>
          </div>
        </div>
      </div>
    );

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 64,
          background: paper,
          color: ink,
        }}
      >
        {body}
        <div style={{ fontSize: 22, color: muted, display: "flex" }}>
          {`${p ? "Forbes, Flipped · " : "Forbes Top 100 · "}every number sourced`}
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
