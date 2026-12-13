/* UAE 데스크 — 페이지 하단 원클릭 공유 바 동작 (단톡방 공유 / 링크 복사) */
(function () {
  'use strict';

  var bar = document.querySelector('[data-uds-share]');
  if (!bar || bar.getAttribute('data-uds-ready') === '1') return;
  bar.setAttribute('data-uds-ready', '1');

  var shareBtn = bar.querySelector('[data-uds-act="share"]');
  var copyBtn = bar.querySelector('[data-uds-act="copy"]');
  var toast = null;
  var toastTimer = null;

  function showToast(msg) {
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'uds-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    // 재노출 시에도 애니메이션이 보이도록 한 프레임 뒤에 클래스 부여
    toast.classList.remove('on');
    void toast.offsetWidth;
    toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('on'); }, 2200);
  }

  function clean(s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  }

  function pageTitle() {
    // 공유 카드(og:title)가 있으면 그 문구를 그대로 쓴다. 없으면 본문 제목(줄바꿈은 공백으로).
    var og = document.querySelector('meta[property="og:title"]');
    var h1 = document.querySelector('main h1, #main h1, .article h1, h1');
    var t = clean(og && og.getAttribute('content')) ||
            clean(h1 && (h1.innerText || h1.textContent)) ||
            clean(document.title);
    if (!t) t = 'UAE 데스크';
    if (t.length > 80) {
      t = t.slice(0, 78).replace(/[\s·,:;/\-–—]+$/, '') + '…';
    }
    return t;
  }

  function pageUrl() {
    var c = document.querySelector('link[rel="canonical"]');
    try {
      if (c && c.href && new URL(c.href).origin === location.origin) {
        return new URL(c.href).href;
      }
    } catch (e) { /* canonical이 깨져 있으면 현재 주소 사용 */ }
    return location.href;
  }

  function shareText() {
    return pageTitle() + '\n' + pageUrl();
  }

  function legacyCopy(text) {
    var ok = false;
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.setAttribute('aria-hidden', 'true');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { ta.setSelectionRange(0, ta.value.length); } catch (e) {}
      ok = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) {
      ok = false;
    }
    return ok;
  }

  function copyLink() {
    var text = shareText();
    function done() { showToast('✓ 복사 완료! 단톡방에 붙여넣기 하세요.'); }
    function fail() {
      if (legacyCopy(text)) { done(); return; }
      showToast('복사가 안 됐어요. 주소창의 링크를 길게 눌러 복사해 주세요.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () {
        if (legacyCopy(text)) { done(); } else { fail(); }
      });
      return;
    }
    if (legacyCopy(text)) { done(); } else { fail(); }
  }

  function sharePage() {
    var title = pageTitle();
    var url = pageUrl();
    if (navigator.share) {
      try {
        var p = navigator.share({ title: title, text: title, url: url });
        if (p && typeof p.then === 'function') {
          p.then(function () {}, function (err) {
            if (err && (err.name === 'AbortError' || err.name === 'NotAllowedError' && /denied/i.test(err.message || ''))) return;
            copyLink();
          });
        }
        return;
      } catch (e) { /* 아래 복사 경로로 */ }
    }
    copyLink();
  }

  if (shareBtn) shareBtn.addEventListener('click', sharePage);
  if (copyBtn) copyBtn.addEventListener('click', copyLink);

  // 시스템 공유창이 없는 환경(리눅스 PC 등)에서는 버튼 하나로 정리하고 이름을 실제 동작에 맞춘다.
  if (shareBtn && !navigator.share) {
    var lbl = shareBtn.querySelector('.tx');
    var ic = shareBtn.querySelector('.ic');
    if (lbl) lbl.textContent = '링크 복사';
    if (ic) ic.textContent = '📋';
    shareBtn.setAttribute('aria-label', '이 페이지 제목과 주소 복사');
    shareBtn.removeEventListener('click', sharePage);
    shareBtn.addEventListener('click', copyLink);
    if (copyBtn) {
      copyBtn.hidden = true;
      copyBtn.setAttribute('aria-hidden', 'true');
    }
    bar.setAttribute('data-uds-mode', 'copy');
  } else {
    bar.setAttribute('data-uds-mode', 'share');
  }
})();
