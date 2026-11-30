# Forbes, Flipped

What the world's 100 richest people actually built — and who owns the rest.

Forbes ranks people by what they kept. In 2024 Jeff Bezos asked for a list ranking people by the wealth they created for others. On 22 Nov 2026, David Senra and Tobi Lütke said someone should build it. This site audits the full **Forbes Real-Time Top 100** (plus six featured mid-cap founders) against company filings, annual reports, and market data — showing equity held by others, jobs, wages, cash taxes paid, CapEx, R&D, and the ~63% of Top-100 fortunes that are inherited, hired, private, hedge funds, crypto issuers, or multi-entity conglomerates.

Every number on the page links to its source.

## Method in one table

| Field | How |
|---|---|
| Stake | Shares from the latest proxy, Form 4, 20-F, or annual report × price at snapshot close (conservative estimates for non-SEC / retired founders) |
| Share kept | stake ÷ market cap |
| Value held by others | market cap − stake |
| Ranked | founders, co-founders, built by acquisition of a standalone public company. Heirs, ex-spouses, hired CEOs, and opaque/private fortunes are listed, not ranked |
| GDP contribution | EBITDA + payroll; payroll is reported where disclosed, otherwise jobs × median pay (a floor) |

No credit splitting: co-founders each show their whole company, so the rows don't add up.

## Re-run the data

Needs Python 3.11.

```
python -m venv .venv
.venv/Scripts/pip install -r pipeline/requirements.txt   # bin/ on macOS/Linux
python pipeline/forbes.py && python pipeline/market.py && python pipeline/sec.py
python pipeline/build.py                     # writes data/companies.json, data/people.json
python -m pytest pipeline/test_data.py -q    # data gates: every number cited, bounds, Top-100 completeness
```

Hand-checked values and filing quotes live in `pipeline/curated.py`.

## Run the site

```
npm install
npm test        # vitest: lib/metrics.ts matches the Python pipeline row by row
npm run dev
```

Next.js App Router, static. `/p/<id>` links directly to any person with a custom 1200×630 share card via `/api/og?id=<id>`.

## Corrections

If a number is wrong, open an issue with the source. Fixes go into `curated.py` with the new citation.
