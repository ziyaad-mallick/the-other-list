"""Data gates for Forbes Top 100 + 6 featured founders. Run: .venv/Scripts/python -m pytest pipeline/test_data.py -q"""
import json
import re
from pathlib import Path

import pytest

DATA = Path(__file__).resolve().parent.parent / "data"
PEOPLE = json.loads((DATA / "people.json").read_text(encoding="utf-8"))
COMPANIES = json.loads((DATA / "companies.json").read_text(encoding="utf-8"))
EVERYDAY = json.loads((DATA / "everyday.json").read_text(encoding="utf-8"))
CONTEXT = json.loads((DATA / "context.json").read_text(encoding="utf-8"))

NUMBER_FIELDS = [
    "market_cap_usd",
    "revenue_usd",
    "operating_income_usd",
    "d_and_a_usd",
    "cash_taxes_paid_usd",
    "rd_usd",
    "payroll_usd",
    "ebitda_usd",
    "jobs",
    "median_pay_usd",
    "sp500_weight_pct",
    "institutional_pct",
    "average_pay_usd",
]


def cited(field):
    s = field["src"]
    return (
        s["url"].startswith("https://")
        and bool(s.get("as_of"))
        and bool(s.get("label"))
        and not s["label"].startswith("http")
    )


@pytest.mark.parametrize("key", sorted(COMPANIES))
def test_every_company_number_is_cited_with_human_label(key):
    c = COMPANIES[key]
    for f in NUMBER_FIELDS:
        if c.get(f) is not None:
            assert cited(c[f]), f"{key}.{f} lacks valid url/as_of/human label"


@pytest.mark.parametrize("p", PEOPLE, ids=lambda p: p["id"])
def test_every_person_number_is_cited_with_human_label(p):
    assert p["forbes"]["url"].startswith("https://www.forbes.com/profile/") and p["forbes"]["as_of"]
    if p["company"] is not None:
        assert cited(p["stake_usd"]), f"{p['id']}.stake_usd lacks valid human label/url"
    else:
        assert p["stake_usd"] is None


def test_no_raw_url_labels():
    for p in PEOPLE:
        if p.get("stake_usd"):
            assert not p["stake_usd"]["src"]["label"].startswith("http"), p["id"]
    for k, c in COMPANIES.items():
        for f, v in c.items():
            if isinstance(v, dict) and isinstance(v.get("src"), dict):
                assert not v["src"].get("label", "").startswith("http"), f"{k}.{f}"


def test_gbp_pence_and_market_cap_sanity():
    for k, c in COMPANIES.items():
        mcap = c["market_cap_usd"]["value"]
        assert 1e9 <= mcap <= 6e12, f"{k} market cap out of plausible range: {mcap}"


@pytest.mark.parametrize("p", [x for x in PEOPLE if x["company"] is not None], ids=lambda p: p["id"])
def test_stake_is_bounded(p):
    mcap = COMPANIES[p["company"]]["market_cap_usd"]["value"]
    assert 0 < p["stake_usd"]["value"] <= mcap, p["id"]
    assert 0 <= p["share_kept_pct"] <= 100, p["id"]
    assert p["value_held_by_others_usd"] == pytest.approx(mcap - p["stake_usd"]["value"])


def test_top_100_and_featured_complete():
    top100 = [p for p in PEOPLE if p["in_top_100"]]
    featured = [p for p in PEOPLE if p["featured"]]
    assert len(top100) == 100
    assert len(featured) == 6
    assert len(PEOPLE) == 106
    cats = {p["category"] for p in top100}
    assert cats == {"builder", "heir_or_hired", "opaque"}
    for p in PEOPLE:
        assert p["role"] in {
            "founder", "cofounder", "acquirer", "scaled",
            "heir", "hired", "spouse", "early_exit",
            "private", "private_heir", "hedge_fund", "crypto", "sanctioned", "conglomerate",
        }
        assert p["ranked"] == (p["role"] in {"founder", "cofounder", "acquirer", "scaled"})
        assert ("value_rank" in p) == p["ranked"]
    ranked = [p for p in PEOPLE if p["ranked"]]
    assert sorted(p["value_rank"] for p in ranked) == list(range(1, len(ranked) + 1))


def test_unranked_audit_complete():
    unranked = [p for p in PEOPLE if not p["ranked"]]
    assert len(unranked) == 63
    tiers_seen = []
    ranks = []
    for p in unranked:
        a = p.get("audit")
        assert a is not None, f"{p['id']} missing audit"
        assert a["tier"] in {1, 2, 3, 4, 5}, p["id"]
        assert a["tag"] and a["origin"] and a["footprint"] and a["welfare"], p["id"]
        assert cited(a), f"{p['id']}.audit lacks valid url/as_of/human label"
        tiers_seen.append((a["rank"], a["tier"]))
        ranks.append(a["rank"])
    assert sorted(ranks) == list(range(1, 64))
    tiers_sorted = [t for _, t in sorted(tiers_seen)]
    assert tiers_sorted == sorted(tiers_sorted), "audit ranks must be monotonic across tiers 1..5"


def test_opaque_rows_have_reason():
    for p in PEOPLE:
        if p["company"] is None:
            assert not p["ranked"]
            assert isinstance(p.get("reason"), str) and len(p["reason"]) > 15, p["id"]


def test_shared_company_counts():
    counts = {}
    for p in PEOPLE:
        if p["company"]:
            counts[p["company"]] = counts.get(p["company"], 0) + 1
    for p in PEOPLE:
        if p["company"]:
            assert len(p["shares_company_with"]) == counts[p["company"]] - 1, p["id"]


@pytest.mark.parametrize("key", sorted(COMPANIES))
def test_real_economy_sanity(key):
    c = COMPANIES[key]
    assert c["jobs"]["value"] > 0
    rev = c["revenue_usd"]["value"]
    if c.get("payroll_usd"):
        assert 0 < c["payroll_usd"]["value"] <= rev, f"{key}: payroll above revenue"
        assert c["payroll_usd"]["method"] in {"reported", "floor"}
    if c.get("median_pay_usd"):
        assert 15_000 < c["median_pay_usd"]["value"] < 1_000_000, key
    if c.get("rd_usd"):
        assert 0 <= c["rd_usd"]["value"] <= rev, key
    if c["gdp_contribution_usd"]:
        assert c["operating_income_usd"]["value"] <= 0 or c["gdp_contribution_usd"]["value"] > 0, key
        assert c["gdp_contribution_usd"]["value"] <= rev, key
    assert isinstance(c["cash_taxes_paid_usd"]["value"], (int, float)), key


def test_sp500_weights():
    w = [c["sp500_weight_pct"]["value"] for c in COMPANIES.values() if c["sp500_weight_pct"]]
    assert all(0 < x < 15 for x in w)
    assert sum(w) < 75


def test_forbes_ids_and_orders_unique():
    ids = [p["id"] for p in PEOPLE]
    orders = [p["forbes_order"] for p in PEOPLE]
    assert len(set(ids)) == len(PEOPLE)
    assert sorted(orders) == list(range(1, len(PEOPLE) + 1))


CASH_FLOW = ["stock_based_comp_usd", "capex_usd", "dividends_paid_usd"]


@pytest.mark.parametrize("key", sorted(COMPANIES))
def test_cash_flow_fields(key):
    c = COMPANIES[key]
    for f in CASH_FLOW:
        if c.get(f) is not None:
            assert c[f]["value"] >= 0, f"{key}.{f} stored negative"
            assert cited(c[f]), f"{key}.{f} lacks url/as_of/human label"
    assert c["dividends_paid_usd"] is not None, f"{key}: dividends must be a number (0 if none paid)"
    if c.get("capex_usd"):
        assert c["capex_usd"]["value"] <= c["revenue_usd"]["value"] * 2, f"{key}: capex above 2x revenue"


def test_everyday_covers_every_company():
    assert set(EVERYDAY) == set(COMPANIES)


@pytest.mark.parametrize("key", sorted(EVERYDAY))
def test_everyday_impact_is_cited(key):
    e = EVERYDAY[key]
    assert e["text"] and len(e["text"]) < 300
    assert 1 <= len(e["facts"]) <= 4
    for f in e["facts"]:
        assert f["url"].startswith("https://"), key
        assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", f["as_of"]), key
        assert f["source_type"] in {"Company-reported", "Federal data", "Third-party estimate"}, key
        assert f["quote"] and f["figure"] and f["publisher"], key


def test_us_median_wage():
    w = CONTEXT["us_median_wage"]
    assert w["value"] == round(w["hourly"] * 2080, -1)
    assert w["src"]["url"].startswith("https://www.bls.gov/") and w["src"]["as_of"]
