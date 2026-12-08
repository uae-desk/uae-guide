# World Pay Desk (`/global/`)

Three calculators for people whose money crosses borders, published as static files under
`https://uae-desk.github.io/uae-guide/global/`.

| Page | What it does |
| --- | --- |
| `index.html` | Hub: what the site is, a worked 100,000 comparison, method summary |
| `salary-calculator.html` | One gross salary → take-home in US, UK (incl. Scotland), Canada (Ontario), Australia, Singapore, Germany, UAE |
| `fire-calculator.html` | Compound growth with dividend reinvestment, inflation, FIRE number and years to reach it |
| `freelancer-rate-calculator.html` | Hourly rate ⇄ annual take-home, billable hours, costs and tax |
| `about.html`, `privacy.html`, `terms.html`, `contact.html` | Required policy and contact pages (contact opens a public issue on `uae-desk/uae-guide`) |

## Rates

Tax year 2026 throughout (Australia FY 2026-27, UK 2026-27). Sources, per country, are listed on
`about.html` and in the header comment of `assets/tax-engine.js`:

- US — IRS Rev. Proc. 2025-32; IRS Publication 15 (2026) for FICA and the $184,500 wage base
- UK — GOV.UK rates and thresholds for employers 2026 to 2027
- Canada — CRA 2026 federal rates; T4032-ON for Ontario, CPP, CPP2, EI
- Australia — ATO resident rates 2026-27; Medicare levy; LITO
- Singapore — IRAS YA 2026; CPF Board rates from 1 January 2026
- Germany — §32a EStG tariff 2026; SVBezGrV 2026
- UAE — no personal income tax; gratuity under Federal Decree-Law No. 33 of 2021

FX: Exchangerate-API reference rates dated 2026-12-08, hard-coded in `assets/tax-engine.js` so results
are reproducible. Update `FX` and `FX_DATE` together, and the date shown in page footers.

## Structure

```
assets/tax-engine.js        pure tax functions (browser: window.WPTax, module export for tests)
assets/fire-engine.js       pure compound/FIRE functions
assets/freelance-engine.js  pure rate functions
assets/tax-ui.js            renders the comparison (browser only)
assets/fire-ui.js           renders the projection and SVG chart
assets/freelance-ui.js      renders the rate ladder
assets/site.js              nav toggle, footer year
assets/contact.js           prefills a public GitHub issue
assets/style.css            shared styles; Inter self-hosted in assets/fonts (SIL OFL)
```

No external requests: no CDN, no analytics, no tracking. Fonts, scripts and styles are local.

## Tests

```
python3 tests/test_engine.py          # 211 checks: 2026 rates vs hand-computed payslips + invariants
python3 tests/test_other_engines.py   # 27 checks: compound/FIRE and freelance arithmetic
python3 tests/check_pages.py          # serves the folder, drives headless Chrome, saves screenshots
```

`test_engine.py` and `test_other_engines.py` run the production engine files through QuickJS, so the
tests exercise the same code the browser does. Expected figures are derived by hand from the
published tables, not from the engine.

## Deploying

The folder is published as `/global/` inside `uae-desk/uae-guide` (branch `gh-pages`, mirrored on
`main`). Copy the files into `global/`, merge the eight URLs into the repository's root `sitemap.xml`,
and push to both branches. Do not modify the Korean pages or `tools/` at the repository root.
