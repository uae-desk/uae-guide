# UAE 정착 가이드

한국에서 아부다비·두바이로 이주·창업을 준비하는 분을 위한 실무 정리(비자·주거·프리존 법인)를
한 페이지로 담은 정적 사이트입니다.

- 공개 주소: https://sonjunghyun1217-crypto.github.io/uae-guide/
- 배포 방식: GitHub Pages (branch `gh-pages`, path `/`)

## 문의 폼

`index.html`의 `#enquiryForm`은 [SilentForms](https://silentforms.com)의 `https://silentforms.com/api/submit`
엔드포인트로 JSON POST를 보냅니다. HTML에는 `accessKey`(해시 문자열)만 들어가고 수신 이메일 주소는
노출되지 않습니다. 접수된 문의는 키를 발급할 때 확인한 메일함으로 전달됩니다.

- 키 재발급/교체: https://silentforms.com 에서 같은 메일로 새 키 발급 → `index.html`의 `accessKey` 값 교체
- 스팸 방지: 오프스크린 허니팟 필드 `sf_extra` (값이 채워지면 스팸 처리)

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
