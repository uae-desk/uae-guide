# UAE 정착 가이드

한국에서 아부다비·두바이로 이주·창업을 준비하는 분을 위한 실무 정리(비자·주거·프리존 법인)를
한 페이지로 담은 정적 사이트입니다.

- 공개 주소: https://uae-desk.github.io/uae-guide/
- 배포 방식: GitHub Pages (branch `gh-pages`, path `/`)

## 문의 폼

`index.html`의 `#enquiryForm`은 [FlowForm](https://flowform.to)의 `https://flowform.to/e/WwWLJA27862rVqa2`
엔드포인트로 JSON POST를 보냅니다. 이 주소는 이메일 주소를 감춘 알리아스 엔드포인트로, HTML 소스에는 수신
이메일 주소가 드러나지 않습니다. 접수된 문의는 알리아스를 인증한 메일함으로 전달됩니다.

- 전달 확인: 알리아스 인증 메일은 `forms@flowform.to`에서 오며, 처음 몇 통은 스팸함으로 분류될 수 있습니다.
- 스팸 방지: 숨김 허니팟 필드 `_gotcha` (값이 채워지면 접수되지 않음)
- 제목: `_subject` 필드로 `[UAE 가이드 문의] 이름 · 관심분야` 형태로 전달
- 엔드포인트 재발급: https://flowform.to/alias 에서 같은 메일로 새 알리아스 생성 → `ENDPOINT` 상수 교체

## RSS 피드

| 피드 | 주소 | 내용 |
| --- | --- | --- |
| 사이트 전체 | https://uae-desk.github.io/uae-guide/feed.xml | 계산기 8개 + 한국어 가이드 6개 (14 items) |
| UAE Tools Desk | https://uae-desk.github.io/uae-guide/tools/feed.xml | 영문 UAE 계산기 5개 |
| World Pay Desk | https://uae-desk.github.io/uae-guide/global/feed.xml | 글로벌 계산기 3개 |

`build-feed.py`가 RSS 2.0 XML을 생성합니다. 새 페이지를 추가하면 스크립트의 `TOOLS_ITEMS` /
`GLOBAL_ITEMS` / `GUIDE_ITEMS`에 항목을 넣고 `BUILD` 날짜를 올린 뒤 다시 실행하세요.

```
python3 build-feed.py
```

`index.html`, `tools/index.html`, `global/index.html`의 `<head>`에 `<link rel="alternate"
type="application/rss+xml">` 한 줄씩을 넣어 뉴스 리더·봇이 피드를 자동으로 찾게 했습니다.


## Dubai wealth simulator (`/sim/`)

A single-page interactive piece built for social sharing rather than for search:
<https://uae-desk.github.io/uae-guide/sim/>. One salary is converted into tax-free
take-home pay in Dubai and compared with six other countries, then priced against cars,
property, yachts and aircraft. All maths comes from `global/assets/tax-engine.js`, so the
figures match the calculators.

- Files: `sim/index.html`, `sim/sim.css`, `sim/sim.js`, `sim/og.png` (1200x630 social image).
- Nothing is sent anywhere: no analytics, no third-party script; the share card is drawn on a canvas.
- **Toolkit CTA placeholder**: the `$19` card's button (`#btnToolkit`) opens the Polar checkout
  only when the button carries a `data-checkout` URL. Once the store clears payment verification,
  add the URL there: `<button id="btnToolkit" data-checkout="https://buy.polar.sh/polar_cl_...">`.
  Until then it explains that checkout is not open yet.
- Ad slot: the `.ad-slot` block near the CTA is an empty placeholder for the AdSense unit.

## Property ROI & golden visa calculator (`/roi/`)

<https://uae-desk.github.io/uae-guide/roi/> — an English calculator for global buyers
taking a Dubai or Abu Dhabi unit from gross yield to what the owner actually keeps.

- Inputs: emirate, price, size, rent, service charge, vacancy, management, maintenance,
  cash vs mortgage (LTV, rate, term), ownership share, rent and price growth.
- Outputs: gross vs net yield, itemised DLD (4%) or DARI (2%) purchase costs, monthly
  cash flow and cash-on-cash return, DSCR, the AED 2,000,000 golden visa value and
  paid-equity test, and a 10-year cumulative chart. Every input is carried in the URL so
  a shared link reproduces the same numbers.
- Fees: DLD property sale registration schedule, DARI/TAMM Abu Dhabi fees, ICP/DLD/ADDED
  golden visa terms, DLD 2026 service-charge index; sources are listed on the page.
- Files: `roi/index.html`, `roi/og.png`, `roi/assets/inter.woff2`.
- Lead capture posts to the same FlowForm alias as the rest of the site; no personal email
  appears in the source. The `$19` pack button (`#buyBtn`) is a placeholder until a Polar
  checkout URL exists. Ad slots are `data-ad-slot="roi-top"` and `"roi-bottom"`.

## 수정할 때

`main` 브랜치가 원본입니다. **사이트는 `gh-pages` 브랜치에서 서빙되므로, 내용을 고친 뒤에는
`gh-pages`에도 반영해야 실제 페이지가 바뀝니다.**

```
git checkout main
# index.html 수정
git commit -am "Update guide"
git push origin main
git push origin main:gh-pages
```
