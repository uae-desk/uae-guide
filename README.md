# UAE 정착 가이드

한국에서 아부다비·두바이로 이주·창업을 준비하는 분을 위한 실무 정리(비자·주거·프리존 법인)를
한 페이지로 담은 정적 사이트입니다.

- 공개 주소: https://sonjunghyun1217-crypto.github.io/uae-guide/
- 배포 방식: GitHub Pages (branch `gh-pages`, path `/`)

## 문의 폼

`index.html`의 `#enquiryForm`은 [FlowForm](https://flowform.to)의 `https://flowform.to/e/WwWLJA27862rVqa2`
엔드포인트로 JSON POST를 보냅니다. 이 주소는 이메일 주소를 감춘 알리아스 엔드포인트로, HTML 소스에는 수신
이메일 주소가 드러나지 않습니다. 접수된 문의는 알리아스를 인증한 메일함으로 전달됩니다.

- 전달 확인: 알리아스 인증 메일은 `forms@flowform.to`에서 오며, 처음 몇 통은 스팸함으로 분류될 수 있습니다.
- 스팸 방지: 숨김 허니팟 필드 `_gotcha` (값이 채워지면 접수되지 않음)
- 제목: `_subject` 필드로 `[UAE 가이드 문의] 이름 · 관심분야` 형태로 전달
- 엔드포인트 재발급: https://flowform.to/alias 에서 같은 메일로 새 알리아스 생성 → `ENDPOINT` 상수 교체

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
