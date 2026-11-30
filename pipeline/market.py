"""Prices, market caps, FX, institutional ownership (Yahoo Finance via yfinance) and S&P 500 weights (SSGA SPY holdings).

For non-US companies with filer == 'yahoo', also captures latest annual income_stmt / cashflow / employee counts.
Writes data/raw/market.json.
"""
import io
import math
from datetime import datetime, timezone

import openpyxl
import yfinance as yf

from common import DATA, fetch, write_json
from universe import COMPANIES

EXTRA_PRICES = ["GOOG", "BRK-A"]  # second share classes priced separately
FX = {
    "EUR": "EURUSD=X",
    "JPY": "JPYUSD=X",
    "HKD": "HKDUSD=X",
    "CNY": "CNYUSD=X",
    "INR": "INRUSD=X",
    "KRW": "KRWUSD=X",
    "MXN": "MXNUSD=X",
    "GBP": "GBPUSD=X",
    "CHF": "CHFUSD=X",
}
SPY_XLSX = "https://www.ssga.com/us/en/intermediary/library-content/products/fund-data/etfs/us/holdings-daily-us-en-spy.xlsx"


def spy_weights():
    wb = openpyxl.load_workbook(io.BytesIO(fetch(SPY_XLSX, binary=True)), read_only=True)
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    as_of = next((str(r[1]) for r in rows[:6] if r and r[0] and "Holdings" in str(r[0])), None)
    head = next(i for i, r in enumerate(rows) if r and r[0] == "Name")
    cols = rows[head]
    ti, wi = cols.index("Ticker"), cols.index("Weight")
    w = {r[ti]: float(r[wi]) for r in rows[head + 1:] if r and r[ti] and isinstance(r[wi], (int, float))}
    return as_of, w


def _pick_row(df, names):
    if df is None or df.empty:
        return None
    col = df.columns[0]
    for name in names:
        if name in df.index:
            val = df.loc[name, col]
            if val is not None and not (isinstance(val, float) and math.isnan(val)):
                return float(val)
    return None


def _detect_fin_currency(info, inc, trade_cur, fx):
    """Yahoo's financialCurrency is occasionally wrong (e.g. HCLTECH.NS says USD while income_stmt is in INR).
    Cross-check income_stmt Total Revenue against info['totalRevenue'] (which is in trading currency, or USD for some ADRs)
    and marketCap to pick the true unit of income_stmt/cashflow.
    """
    fin_cur = info.get("financialCurrency") or ("GBP" if trade_cur == "GBp" else trade_cur)
    if fin_cur == "GBp":
        fin_cur = "GBP"
    if inc is None or inc.empty or "Total Revenue" not in inc.index:
        return fin_cur
    col = inc.columns[0]
    stmt_rev = inc.loc["Total Revenue", col]
    if stmt_rev is None or (isinstance(stmt_rev, float) and math.isnan(stmt_rev)) or stmt_rev <= 0:
        return fin_cur
    # Compare stmt_rev * fx[cand] against info['totalRevenue'] * fx[trade_cur_norm] when available
    t_cur = "GBP" if trade_cur == "GBp" else trade_cur
    info_rev = info.get("totalRevenue")
    if info_rev and t_cur in fx and fin_cur in fx and t_cur != fin_cur:
        # Yahoo info['totalRevenue'] is usually in financialCurrency; compare ratio to market_cap_usd
        mcap_usd = (info.get("marketCap") or 0) * fx[trade_cur]
        rev_as_fin = stmt_rev * fx[fin_cur]
        rev_as_trade = stmt_rev * fx[t_cur]
        # If treating stmt_rev as fin_cur makes revenue > 3x market cap while trade_cur makes it <= 2x, it's in trade_cur
        if mcap_usd > 0 and rev_as_fin > mcap_usd * 3 and rev_as_trade <= mcap_usd * 2:
            return t_cur
    return fin_cur


def _yahoo_financials(ticker, info, trade_cur, fx):
    inc = ticker.income_stmt
    cf = ticker.cashflow
    fy_end = str(inc.columns[0])[:10] if inc is not None and not inc.empty else None
    fin_cur = _detect_fin_currency(info, inc, trade_cur, fx)
    return {
        "fy_end": fy_end,
        "fin_currency": fin_cur,
        "jobs": info.get("fullTimeEmployees"),
        "held_insiders_pct": round(float(info["heldPercentInsiders"]) * 100, 3) if info.get("heldPercentInsiders") is not None else None,
        "revenue": _pick_row(inc, ["Total Revenue", "Operating Revenue"]),
        "operating_income": _pick_row(inc, ["Operating Income", "EBIT"]),
        "rd": _pick_row(inc, ["Research And Development"]),
        "d_and_a": _pick_row(cf, ["Depreciation And Amortization", "Depreciation Amortization Depletion", "Depreciation"]),
        "capex": _pick_row(cf, ["Capital Expenditure", "Purchase Of PPE"]),
        "cash_taxes_paid": _pick_row(cf, ["Income Tax Paid Supplemental Data"]) or _pick_row(inc, ["Tax Provision"]),
        "cash_taxes_is_provision": _pick_row(cf, ["Income Tax Paid Supplemental Data"]) is None and _pick_row(inc, ["Tax Provision"]) is not None,
        "dividends_paid": _pick_row(cf, ["Cash Dividends Paid", "Common Stock Dividend Paid"]),
        "stock_based_comp": _pick_row(cf, ["Stock Based Compensation"]),
    }


def run():
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    fx = {cur: yf.Ticker(sym).fast_info.last_price for cur, sym in FX.items()}
    fx["USD"] = 1.0
    fx["GBp"] = fx["GBP"] / 100.0  # London Stock Exchange quotes in pence
    as_of, weights = spy_weights()
    out = {"fetched_at": now, "fx_to_usd": fx, "spy_holdings_as_of": as_of, "companies": {}, "prices": {}}
    for sym in EXTRA_PRICES:
        out["prices"][sym] = yf.Ticker(sym).fast_info.last_price
    for key, c in COMPANIES.items():
        t = yf.Ticker(c["yahoo"])
        fi = t.fast_info
        cur = fi.currency
        try:
            mh = t.major_holders
            inst = float(mh.loc["institutionsPercentHeld", "Value"]) * 100
        except Exception:
            inst = None
        w = sum(weights.get(s, 0.0) for s in c["sp500"]) if c["sp500"] else None
        rec = {
            "yahoo": c["yahoo"],
            "currency": cur,
            "price": fi.last_price,
            "market_cap_local": fi.market_cap,
            "market_cap_usd": fi.market_cap * fx[cur],
            "institutional_pct": inst,
            "sp500_weight_pct": w,
            "quote_url": f"https://finance.yahoo.com/quote/{c['yahoo']}/",
            "holders_url": f"https://finance.yahoo.com/quote/{c['yahoo']}/holders/",
        }
        if c["filer"] == "yahoo":
            info = t.info or {}
            rec["financials"] = _yahoo_financials(t, info, cur, fx)
        out["companies"][key] = rec
        print(f"{key:13} {cur:4} price={fi.last_price:,.2f} mcap_usd=${fi.market_cap * fx[cur] / 1e9:,.1f}B inst={inst} sp500={w}")
    write_json(DATA / "raw" / "market.json", out)
    print("SPY as of", as_of, "| fetched", len(out["companies"]), "companies")


if __name__ == "__main__":
    run()
