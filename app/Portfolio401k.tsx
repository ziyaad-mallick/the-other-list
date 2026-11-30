"use client";

import { useState } from "react";
import { money } from "@/lib/data";

export default function Portfolio401k({
  allTop100WeightPct,
  rankedWeightPct,
  sp500Count,
}: {
  allTop100WeightPct: number;
  rankedWeightPct: number;
  sp500Count: number;
}) {
  const [balance, setBalance] = useState(50000);
  const dollarsAll = (balance * allTop100WeightPct) / 100;
  const dollarsBuilders = (balance * rankedWeightPct) / 100;

  return (
    <div className="portfolio-box" aria-label="S&P 500 401(k) exposure across Top-100 companies">
      <div className="anatomy-head">
        <span>In your S&amp;P 500 401(k)</span>
        <span className="anatomy-sub">{sp500Count} of these Top-100 firms sit in the index</span>
      </div>
      <div className="portfolio-row">
        <label className="small">
          If your fund holds $
          <input
            type="number"
            min={0}
            step={1000}
            value={balance}
            onChange={(e) => setBalance(Math.max(0, Number(e.target.value) || 0))}
          />
          ,{" "}
        </label>
        <strong className="portfolio-val">{money(dollarsAll, 0)}</strong>
        <span className="small">
          {" "}
          ({allTop100WeightPct.toFixed(1)}% — incl. {money(dollarsBuilders, 0)} in ranked builders) is in these companies.
        </span>
      </div>
      <p className="portfolio-caveat">
        Yet the bottom half of US households own just 0.6% of all stock; the top 1% own 50.9%.
      </p>
    </div>
  );
}
