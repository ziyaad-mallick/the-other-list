"""Snapshot Forbes real-time ranks and net worth for Top 100 + featured founders -> data/raw/forbes.json."""
from datetime import datetime, timezone

from common import DATA, fetch_json, write_json
from universe import PEOPLE

URL = "https://www.forbes.com/forbesapi/person/rtb/0/position/true.json?fields=rank,uri,personName,finalWorth,source,countryOfCitizenship,selfMade,timestamp&limit=3200"


def run():
    rows = fetch_json(URL)["personList"]["personsLists"]
    by_uri = {r["uri"]: r for r in rows}
    out = {}
    for p in PEOPLE:
        r = by_uri[p["forbes_uri"]]  # KeyError here means Forbes changed a profile slug: fix universe.py
        ts = datetime.fromtimestamp(r["timestamp"] / 1000, tz=timezone.utc)
        sm = r.get("selfMade")
        if isinstance(sm, dict):
            sm = sm.get("selfMade")
        out[p["id"]] = {
            "rank": r["rank"],
            "net_worth_usd": round(r["finalWorth"] * 1e6),
            "forbes_source": r["source"],
            "country": r.get("countryOfCitizenship") or p.get("country"),
            "self_made": sm,
            "as_of": ts.date().isoformat(),
            "url": f"https://www.forbes.com/profile/{p['forbes_uri']}/",
        }
    write_json(DATA / "raw" / "forbes.json", out)
    # Also save top-100 list order for audit checks
    top100 = [
        {"rank": r["rank"], "uri": r["uri"], "name": r["personName"], "net_worth_usd": round(r["finalWorth"] * 1e6)}
        for r in rows[:100]
    ]
    write_json(DATA / "raw" / "forbes_top100.json", top100)
    print(f"wrote {len(out)} people to data/raw/forbes.json (top100 snapshot saved)")


if __name__ == "__main__":
    run()
