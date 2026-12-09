/* ─────────────────────────────────────────────────────────────
   얼굴나이 랩 · app.js
   사진은 이 파일 안에서만 처리됩니다 (서버 전송 없음).
   - 얼굴 인식: MediaPipe Face Landmarker (공개 CDN, 사진 데이터는 전송하지 않음)
   - 실패 시: 피부색 영역 기반 간이 측정으로 자동 대체
   ───────────────────────────────────────────────────────────── */
(() => {
'use strict';

const CDN_VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
const CDN_WASM   = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL_URL  = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const FACE_W_TARGET = 300;   // 분석 기준 얼굴 폭(px)
const MAX_SRC = 900;         // 분석/미리보기 원본 최대 변

/* 지표 → 0..1 정규화 구간 (사진 크기·조명 편차를 줄이기 위한 캘리브레이션) */
const CAL = {
  wrForehead: [3.2, 22],
  wrGlabella: [4.0, 20],
  dark:       [0.95, 0.72],
  crow:       [6.0, 24],
  fold:       [6.0, 22],
  tex:        [8.0, 20],
  jawSharp:   [3.0, 14],
  jowl:       [0.90, 1.05]
};

const TOGGLES = {
  botox:   { label: '보톡스',    gain: { forehead: 10 } },
  lifting: { label: '리프팅',    gain: { cheek: 8, jaw: 8 } },
  eye:     { label: '눈가 케어', gain: { eye: 10 } }
};

const WEIGHT = { forehead: .26, eye: .30, cheek: .24, jaw: .20 };

const REGION_INFO = {
  forehead: { name: '이마·미간', sub: '표정 주름' },
  eye:      { name: '눈가',      sub: '그늘·잔주름' },
  cheek:    { name: '팔자·볼',   sub: '그늘·탄력' },
  jaw:      { name: '턱선',      sub: '윤곽·처짐' }
};

const DEBUG = /[?&]debug=1/.test(location.search);
const $ = (s) => document.querySelector(s);
const els = {};
const S = {
  src: null, face: null, rois: null, mask: null, metrics: null, scores: null,
  baseAge: 0, toggles: { botox: false, lifting: false, eye: false },
  actualAge: null, mode: 'mesh', afterCache: null, afterKey: '',
  clip: 0, busy: false, sample: false
};

/* ── 유틸 ── */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
function norm(v, range, invert) {
  const [a, b] = range;
  let t = clamp((v - a) / (b - a), 0, 1);
  return invert ? 1 - t : t;
}
function mkCanvas(w, h, read) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  if (read) c.getContext('2d', { willReadFrequently: true });
  return c;
}
function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
  });
}
function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
const tick = (ms) => new Promise(r => setTimeout(r, ms));

/* ── 1. 이미지 ── */
async function loadImageFromBlob(blob) {
  if (window.createImageBitmap) {
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (e) {}
    try { return await createImageBitmap(blob); } catch (e) {}
  }
  return await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
    img.src = url;
  });
}
function drawToSource(img) {
  const iw = img.width || img.naturalWidth;
  const ih = img.height || img.naturalHeight;
  const scale = Math.min(1, MAX_SRC / Math.max(iw, ih));
  const W = Math.round(iw * scale), H = Math.round(ih * scale);
  const c = mkCanvas(W, H, true);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, W, H);
  return c;
}

/* ── 2. 얼굴 찾기 ── */
let landmarkerPromise = null;
async function getLandmarker() {
  if (landmarkerPromise) return landmarkerPromise;
  landmarkerPromise = (async () => {
    const vision = await import(CDN_VISION);
    const fileset = await vision.FilesetResolver.forVisionTasks(CDN_WASM);
    const opts = (delegate) => ({
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'IMAGE',
      numFaces: 1
    });
    try { return await vision.FaceLandmarker.createFromOptions(fileset, opts('GPU')); }
    catch (e) { return await vision.FaceLandmarker.createFromOptions(fileset, opts('CPU')); }
  })();
  landmarkerPromise.catch(() => { landmarkerPromise = null; });
  return landmarkerPromise;
}
async function detectLandmarks(canvas) {
  const lm = await withTimeout(getLandmarker(), 14000);
  const res = lm.detect(canvas);
  const pts = res && res.faceLandmarks && res.faceLandmarks[0];
  return pts && pts.length > 400 ? pts : null;
}
function isSkin(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (r > 95 && g > 40 && b > 20 && mx - mn > 15 && Math.abs(r - g) > 12 && r > g && r > b) return true;
  if (r > 150 && g > 110 && b > 90 && mx - mn > 8 && r > g && g > b - 4) return true;
  if (r > 55 && r <= 150 && r >= g && g >= b - 6 && r - b > 12 && r - g > 4) return true;
  return false;
}
function detectFaceBySkin(canvas) {
  const W = canvas.width, H = canvas.height;
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const colHist = new Float32Array(W), rowHist = new Float32Array(H);
  const step = Math.max(1, Math.round(Math.min(W, H) / 220));
  let total = 0;
  for (let y = 0; y < H; y += step) {
    for (let x = 0; x < W; x += step) {
      const p = (y * W + x) * 4;
      if (isSkin(d[p], d[p + 1], d[p + 2])) { colHist[x]++; rowHist[y]++; total++; }
    }
  }
  if (total < (W * H) / (step * step) * 0.012) return null;
  const bounds = (hist, len) => {
    const sum = hist.reduce((a, b) => a + b, 0);
    let acc = 0, lo = 0, hi = len - 1;
    for (let i = 0; i < len; i++) { acc += hist[i]; if (acc >= sum * 0.06) { lo = i; break; } }
    acc = 0;
    for (let i = len - 1; i >= 0; i--) { acc += hist[i]; if (acc >= sum * 0.06) { hi = i; break; } }
    return [lo, hi];
  };
  const [x0, x1] = bounds(colHist, W);
  const [y0, y1] = bounds(rowHist, H);
  let w = x1 - x0, h = y1 - y0;
  if (w < W * 0.12 || h < H * 0.12) return null;
  if (h > w * 1.5) h = w * 1.45;
  return { cx: x0 + w / 2, cy: y0 + h / 2, w, h, top: y0, bottom: y0 + h, src: 'skin' };
}
function faceBoxFromLandmarks(lm, W, H) {
  const idx = [234, 454, 127, 356, 172, 397, 58, 288, 10, 152];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  idx.forEach(i => {
    const x = lm[i].x * W, y = lm[i].y * H;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  });
  const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w, h, top: y0, bottom: y1, src: 'mesh' };
}

/* ── 3. 얼굴 폭 기준 정규화 ── */
function normalizeToFace(canvasA, faceA) {
  const scale = clamp(FACE_W_TARGET / faceA.w, 0.25, 4);
  let W = Math.round(canvasA.width * scale);
  let H = Math.round(canvasA.height * scale);
  const cap = Math.max(W, H) > 1100 ? 1100 / Math.max(W, H) : 1;
  W = Math.round(W * cap); H = Math.round(H * cap);
  const c = mkCanvas(W, H, true);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvasA, 0, 0, W, H);
  const k = scale * cap;
  return { canvas: c, k, face: { cx: faceA.cx * k, cy: faceA.cy * k, w: faceA.w * k, h: faceA.h * k } };
}

/* ── 4. 부위 영역 ── */
const rect = (cx, cy, w, h) => ({ x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2 });
const midRect = (a, b, w, h) => rect((a.x + b.x) / 2, (a.y + b.y) / 2, w, h);

function roisFromLandmarks(lm, W, H, face) {
  const P = (i) => ({ x: lm[i].x * W, y: lm[i].y * H });
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const fw = face.w, fh = face.h, cx = face.cx;
  const p10 = P(10), p152 = P(152);
  const browY = (P(105).y + P(334).y) / 2;
  const noseY = P(168).y;
  const mouthY = (P(0).y + P(17).y) / 2;
  const chinY = p152.y;
  const topY = Math.min(p10.y, browY - fh * 0.16);
  const foreSpan = Math.max(fh * 0.12, browY - topY);

  const eyeLc = mid(P(33), P(133));
  const eyeRc = mid(P(263), P(362));
  const outL = Math.sign(eyeLc.x - cx) || -1;
  const outR = Math.sign(eyeRc.x - cx) || 1;
  const lidL = P(145), lidR = P(374);

  const rois = {
    forehead: {
      x0: cx - fw * 0.25, x1: cx + fw * 0.25,
      y0: topY + foreSpan * 0.30,
      y1: browY - foreSpan * 0.18
    },
    glabella: rect(P(168).x, noseY - fh * 0.045, fw * 0.085, fh * 0.075),
    eyeL: rect(lidL.x, lidL.y + fh * 0.055, fw * 0.14, fh * 0.040),
    eyeR: rect(lidR.x, lidR.y + fh * 0.055, fw * 0.14, fh * 0.040),
    crowL: rect(eyeLc.x + outL * fw * 0.155, eyeLc.y + fh * 0.020, fw * 0.06, fh * 0.05),
    crowR: rect(eyeRc.x + outR * fw * 0.155, eyeRc.y + fh * 0.020, fw * 0.06, fh * 0.05),
    cheekL: rect(eyeLc.x + outL * fw * 0.07, lerp(noseY, mouthY, 0.42), fw * 0.15, fh * 0.10),
    cheekR: rect(eyeRc.x + outR * fw * 0.07, lerp(noseY, mouthY, 0.42), fw * 0.15, fh * 0.10),
    nasoL: midRect(P(129), P(61), fw * 0.09, fh * 0.11),
    nasoR: midRect(P(358), P(291), fw * 0.09, fh * 0.11),
    jawL: rect(lerp(P(172).x, p152.x, 0.40), lerp(P(172).y, chinY, 0.40), fw * 0.13, fh * 0.085),
    jawR: rect(lerp(P(397).x, p152.x, 0.40), lerp(P(397).y, chinY, 0.40), fw * 0.13, fh * 0.085)
  };
  rois.liftBand = { y0: lerp(noseY, mouthY, 0.55), y1: chinY + fh * 0.02 };
  rois.anchor = { browY, noseY, mouthY, chinY };
  return rois;
}

function roisProportional(face) {
  const { cx, cy, w: fw, h: fh } = face;
  const x = (t) => cx + fw * (t - 0.5);
  const y = (t) => cy + fh * (t - 0.5);
  const rois = {
    forehead: { x0: x(0.26), x1: x(0.74), y0: y(0.12), y1: y(0.27) },
    glabella: rect(cx, y(0.33), fw * 0.11, fh * 0.07),
    eyeL: rect(x(0.34), y(0.435), fw * 0.17, fh * 0.06),
    eyeR: rect(x(0.66), y(0.435), fw * 0.17, fh * 0.06),
    crowL: rect(x(0.19), y(0.43), fw * 0.11, fh * 0.10),
    crowR: rect(x(0.81), y(0.43), fw * 0.11, fh * 0.10),
    cheekL: rect(x(0.35), y(0.57), fw * 0.16, fh * 0.10),
    cheekR: rect(x(0.65), y(0.57), fw * 0.16, fh * 0.10),
    nasoL: rect(x(0.42), y(0.63), fw * 0.10, fh * 0.13),
    nasoR: rect(x(0.58), y(0.63), fw * 0.10, fh * 0.13),
    jawL: rect(x(0.30), y(0.83), fw * 0.18, fh * 0.12),
    jawR: rect(x(0.70), y(0.83), fw * 0.18, fh * 0.12)
  };
  rois.liftBand = { y0: y(0.60), y1: y(0.98) };
  rois.anchor = { browY: y(0.30), noseY: y(0.42), mouthY: y(0.66), chinY: y(0.92) };
  return rois;
}

function clampRois(rois, W, H) {
  Object.values(rois).forEach(r => {
    if (!r || typeof r.x0 !== 'number') return;
    r.x0 = clamp(r.x0, 1, W - 4);
    r.x1 = clamp(r.x1, r.x0 + 4, W - 2);
    r.y0 = clamp(r.y0, 1, H - 4);
    r.y1 = clamp(r.y1, r.y0 + 4, H - 2);
  });
}

/* ── 5. 픽셀 지표 ── */
function prepPixels(canvas) {
  const W = canvas.width, H = canvas.height;
  const data = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const lum = new Float32Array(W * H);
  for (let i = 0, p = 0; i < lum.length; i++, p += 4) {
    lum[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }
  const gx = new Float32Array(W * H), gy = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      gx[i] = lum[i + 1] - lum[i - 1];
      gy[i] = lum[i + W] - lum[i - W];
    }
  }
  return { W, H, data, lum, gx, gy };
}

function regionStats(px, r) {
  const { W, H, lum, gx, gy } = px;
  const x0 = clamp(Math.round(r.x0), 2, W - 3), x1 = clamp(Math.round(r.x1), x0 + 2, W - 2);
  const y0 = clamp(Math.round(r.y0), 2, H - 3), y1 = clamp(Math.round(r.y1), y0 + 2, H - 2);
  let sum = 0, n = 0;
  const hgx = new Uint32Array(256), hgy = new Uint32Array(256), hm = new Uint32Array(256);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      sum += lum[i]; n++;
      const ax = Math.min(255, Math.abs(gx[i]) * 2.2) | 0;
      const ay = Math.min(255, Math.abs(gy[i]) * 2.2) | 0;
      const am = Math.min(255, Math.hypot(gx[i], gy[i]) * 2.2) | 0;
      hgx[ax]++; hgy[ay]++; hm[am]++;
    }
  }
  const pct = (hist, q) => {
    let acc = 0; const target = n * q;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= target) return v / 2.2; }
    return 0;
  };
  return { lum: n ? sum / n : 0, p85x: pct(hgx, .85), p85y: pct(hgy, .85), p85m: pct(hm, .85), n };
}

function buildSkinMask(canvas) {
  const W = canvas.width, H = canvas.height;
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const m = new Uint8ClampedArray(W * H);
  for (let i = 0, p = 0; i < W * H; i++, p += 4) m[i] = isSkin(d[p], d[p + 1], d[p + 2]) ? 255 : 0;
  const soft = new Uint8ClampedArray(W * H);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      let s = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += m[i + dy * W + dx];
      soft[i] = s / 9;
    }
  }
  const img = new ImageData(W, H);
  for (let i = 0, p = 0; i < W * H; i++, p += 4) {
    img.data[p] = 255; img.data[p + 1] = 255; img.data[p + 2] = 255; img.data[p + 3] = soft[i];
  }
  const c = mkCanvas(W, H, true);
  c.getContext('2d').putImageData(img, 0, 0);
  return { canvas: c, data: soft };
}

function jowlFromMask(px, yTop, yJaw) {
  const { W, H, maskW } = px;
  if (!maskW) return 0.92;
  const width = (yy) => {
    yy = clamp(Math.round(yy), 1, H - 1);
    let first = -1, last = -1;
    for (let x = 0; x < W; x++) {
      if (maskW[yy * W + x] > 140) { if (first < 0) first = x; last = x; }
    }
    return (first >= 0 && last > first) ? last - first : 0;
  };
  const a = width(yTop), b = width(yJaw);
  if (!a || !b) return 0.92;
  return clamp(b / a, 0.7, 1.3);
}

function measure(px, rois) {
  const st = (r) => regionStats(px, r);
  const f = st(rois.forehead), g = st(rois.glabella);
  const eL = st(rois.eyeL), eR = st(rois.eyeR);
  const cL = st(rois.crowL), cR = st(rois.crowR);
  const chL = st(rois.cheekL), chR = st(rois.cheekR);
  const nL = st(rois.nasoL), nR = st(rois.nasoR);
  const jL = st(rois.jawL), jR = st(rois.jawR);

  const cheekLum = (chL.lum + chR.lum) / 2 || 1;
  const undereyeLum = (eL.lum + eR.lum) / 2;
  const yTop = Math.round(lerp(rois.anchor.noseY, rois.anchor.mouthY, 0.30));
  const yJaw = Math.round(lerp(rois.anchor.mouthY, rois.anchor.chinY, 0.66));

  return {
    dark: undereyeLum / cheekLum,
    crow: Math.max(cL.p85m, cR.p85m),
    fold: (nL.p85x + nR.p85x) / 2,
    tex: (chL.p85m + chR.p85m) / 2,
    jawSharp: (jL.p85x + jR.p85x) / 2,
    wrinkle: f.p85y * 0.62 + g.p85x * 0.38,
    jowl: jowlFromMask(px, yTop, yJaw),
    cheekLum, undereyeLum
  };
}

function scoresFromMetrics(m) {
  return {
    forehead: clamp(100 - 78 * norm(m.wrinkle, CAL.wrForehead), 15, 98),
    eye:      clamp(100 - 60 * norm(m.dark, CAL.dark) - 40 * norm(m.crow, CAL.crow), 15, 98),
    cheek:    clamp(100 - 55 * norm(m.fold, CAL.fold) - 55 * norm(m.tex, CAL.tex), 15, 98),
    jaw:      clamp(56 + 30 * norm(m.jawSharp, CAL.jawSharp) - 18 * norm(m.jowl, CAL.jowl), 15, 98)
  };
}
const overall = (s) =>
  s.forehead * WEIGHT.forehead + s.eye * WEIGHT.eye + s.cheek * WEIGHT.cheek + s.jaw * WEIGHT.jaw;

function ageFrom(score) {
  const t = clamp((100 - score) / 100, 0, 1);
  return Math.round(clamp(20 + 62 * Math.pow(t, 0.72), 19, 78));
}

/* ── 6. 시뮬레이션 필터 ── */
function buildAfterCanvas() {
  const src = S.src;
  if (!src) return null;
  const any = Object.values(S.toggles).some(Boolean);
  if (!any) return src;

  const W = src.width, H = src.height;
  const out = mkCanvas(W, H, true);
  const ctx = out.getContext('2d');

  // 기본 톤: 맑게
  ctx.filter = 'brightness(1.075) saturate(1.06) contrast(1.01)';
  ctx.drawImage(src, 0, 0);
  ctx.filter = 'none';

  // 1) 피부 전체 부드럽게 (마스크 적용)
  const softBlur = mkCanvas(W, H, true);
  const sb = softBlur.getContext('2d');
  sb.filter = `blur(${Math.max(2.0, W * 0.0065)}px)`;
  sb.drawImage(out, 0, 0);
  sb.filter = 'none';
  sb.globalCompositeOperation = 'destination-in';
  sb.drawImage(S.mask.canvas, 0, 0);
  ctx.globalAlpha = 0.62;
  ctx.drawImage(softBlur, 0, 0);
  ctx.globalAlpha = 1;

  // 은은한 광채 (윤기)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.16;
  ctx.drawImage(softBlur, 0, 0);
  ctx.restore();

  // 2) 부위 집중 보정 (강한 블러 + 페더 마스크)
  const roiBlur = mkCanvas(W, H, true);
  const rb = roiBlur.getContext('2d');
  rb.filter = `blur(${Math.max(3.6, W * 0.016)}px) brightness(1.02)`;
  rb.drawImage(out, 0, 0);
  rb.filter = 'none';
  rb.globalCompositeOperation = 'destination-in';
  rb.drawImage(S.mask.canvas, 0, 0);
  rb.globalCompositeOperation = 'source-over';

  const scratch = mkCanvas(W, H, true);
  const sc = scratch.getContext('2d');
  const featherPaint = (r, alpha) => {
    if (!r) return;
    const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
    const rx = (r.x1 - r.x0) / 2 + W * 0.012, ry = (r.y1 - r.y0) / 2 + W * 0.012;
    sc.clearRect(0, 0, W, H);
    sc.globalCompositeOperation = 'source-over';
    sc.drawImage(roiBlur, 0, 0);
    sc.globalCompositeOperation = 'destination-in';
    const grad = sc.createRadialGradient(cx, cy, Math.min(rx, ry) * 0.45, cx, cy, Math.max(rx, ry) * 1.18);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(.62, 'rgba(255,255,255,.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    sc.fillStyle = grad;
    sc.save();
    sc.translate(cx, cy);
    sc.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    sc.beginPath();
    sc.arc(0, 0, Math.max(rx, ry) * 1.2, 0, Math.PI * 2);
    sc.fill();
    sc.restore();
    sc.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    ctx.drawImage(scratch, 0, 0);
    ctx.globalAlpha = 1;
  };

  if (S.toggles.botox) {
    featherPaint(S.rois.forehead, 0.95);
    featherPaint(S.rois.glabella, 0.9);
  }
  if (S.toggles.eye) {
    featherPaint(S.rois.eyeL, 0.9);
    featherPaint(S.rois.eyeR, 0.9);
    featherPaint(S.rois.crowL, 0.85);
    featherPaint(S.rois.crowR, 0.85);
  }
  if (S.toggles.lifting) {
    featherPaint(S.rois.cheekL, 0.85);
    featherPaint(S.rois.cheekR, 0.85);
    featherPaint(S.rois.nasoL, 0.8);
    featherPaint(S.rois.nasoR, 0.8);
  }

  // 3) 눈밑 그늘 밝히기
  if (S.toggles.eye) {
    const glow = (r) => {
      if (!r) return;
      const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
      const rx = (r.x1 - r.x0) * 1.05, ry = (r.y1 - r.y0) * 1.7;
      ctx.save();
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry));
      g.addColorStop(0, 'rgba(255,246,240,1)');
      g.addColorStop(.45, 'rgba(255,242,236,.62)');
      g.addColorStop(1, 'rgba(255,240,235,0)');
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      // 한 번 더 밝게 (screen)
      const g2 = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry) * 0.85);
      g2.addColorStop(0, 'rgba(255,248,243,.34)');
      g2.addColorStop(1, 'rgba(255,248,243,0)');
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 0.9, ry * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    glow(S.rois.eyeL); glow(S.rois.eyeR);
  }

  // 4) 픽셀 보정: 홍조·잡티 완화 + 턱선 선명
  const id = ctx.getImageData(0, 0, W, H);
  const d = id.data;
  const refC = mkCanvas(W, H, true);
  const rc = refC.getContext('2d');
  rc.filter = `blur(${Math.max(1.2, W * 0.004)}px)`;
  rc.drawImage(out, 0, 0);
  const ref = rc.getImageData(0, 0, W, H).data;
  const mask = S.mask.data;
  const jL = S.rois.jawL, jR = S.rois.jawR;
  const inJaw = (x, y) =>
    (x > jL.x0 && x < jL.x1 && y > jL.y0 && y < jL.y1) ||
    (x > jR.x0 && x < jR.x1 && y > jR.y0 && y < jR.y1);
  const sharpAmt = S.toggles.lifting ? 0.62 : 0.22;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const a = mask[i] / 255;
      if (a <= 0.02) continue;
      const p = i * 4;
      let r = d[p], g = d[p + 1], b = d[p + 2];
      const m2 = (g + b) / 2;
      if (r > m2) r -= (r - m2) * 0.44 * a;          // 붉은기·홍조 완화
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      const lift = 1 + 0.085 * a * (1 - l / 255);     // 중간톤 맑게
      r *= lift; g *= lift; b *= lift;
      if (S.toggles.lifting && inJaw(x, y)) {         // 턱선 윤곽 선명
        const rl = 0.299 * ref[p] + 0.587 * ref[p + 1] + 0.114 * ref[p + 2];
        const diff = (l - rl) * sharpAmt * a;
        r += diff; g += diff; b += diff;
      }
      d[p] = r > 255 ? 255 : r < 0 ? 0 : r;
      d[p + 1] = g > 255 ? 255 : g < 0 ? 0 : g;
      d[p + 2] = b > 255 ? 255 : b < 0 ? 0 : b;
    }
  }
  ctx.putImageData(id, 0, 0);

  // 5) 리프팅 워프: 아랫얼굴을 살짝 올리고 좁힘
  if (S.toggles.lifting && S.rois.liftBand) {
    const band = S.rois.liftBand;
    const warp = mkCanvas(W, H, true);
    warp.getContext('2d').drawImage(out, 0, 0);
    const y0 = clamp(band.y0, 0, H - 2), y1 = clamp(band.y1, y0 + 10, H);
    const bandH = y1 - y0;
    const maxShift = bandH * 0.095;
    const cx = S.face.cx, fw = S.face.w;
    const sw = Math.min(fw * 1.3, W);
    const step = 2;
    for (let yy = y0; yy < y1; yy += step) {
      const t = (yy - y0) / bandH;
      const taper = Math.pow(Math.sin(Math.PI * clamp(t, 0, 1)), 0.75);
      const dy = -maxShift * taper;
      const squeeze = 1 + 0.042 * taper;
      const sh = Math.min(step, y1 - yy);
      const srcW = sw / squeeze;
      const srcX = clamp(cx - srcW / 2, 0, W - 4);
      const destW = Math.min(sw, W - (cx - sw / 2));
      ctx.drawImage(warp, srcX, yy, Math.min(srcW, W - srcX), sh, cx - sw / 2, yy + dy, destW, sh + 1);
    }
  }

  return out;
}

function afterCanvas() {
  const key = Object.entries(S.toggles).map(([k, v]) => k + (v ? 1 : 0)).join('');
  if (S.afterCache && S.afterKey === key) return S.afterCache;
  S.afterKey = key;
  S.afterCache = buildAfterCanvas();
  return S.afterCache;
}

/* ── 7. 미리보기 ── */
function faceCrop(srcCanvas, face, aspect) {
  const W = srcCanvas.width, H = srcCanvas.height;
  let ch = face.h * 1.5;
  let cw = ch * aspect;
  if (cw < face.w * 1.42) { cw = face.w * 1.42; ch = cw / aspect; }
  if (cw > W * 0.98) { cw = W * 0.98; ch = cw / aspect; }
  if (ch > H * 0.98) { ch = H * 0.98; cw = ch * aspect; }
  const sx = clamp(face.cx - cw / 2, 0, Math.max(0, W - cw));
  const sy = clamp(face.cy + face.h * 0.06 - ch / 2, 0, Math.max(0, H - ch));
  return { sx, sy, sw: cw, sh: ch };
}

function drawPreview() {
  if (!S.src) return;
  const frame = els.compareFrame;
  const rectF = frame.getBoundingClientRect();
  const cssW = Math.max(240, rectF.width || 360);
  const aspect = cssW / Math.max(1, rectF.height || cssW * (3.4 / 3));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.round(cssW * dpr);
  const chh = Math.round(cw / aspect);
  const crop = faceCrop(S.src, S.face, aspect);

  [els.cvBefore, els.cvAfter].forEach(cv => {
    if (cv.width !== cw || cv.height !== chh) { cv.width = cw; cv.height = chh; }
  });
  const bctx = els.cvBefore.getContext('2d');
  bctx.clearRect(0, 0, cw, chh);
  bctx.imageSmoothingQuality = 'high';
  bctx.drawImage(S.src, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, cw, chh);

  if (DEBUG) {
    const k = cw / crop.sw;
    bctx.save();
    bctx.lineWidth = 2;
    bctx.font = '600 12px sans-serif';
    Object.entries(S.rois).forEach(([name, r]) => {
      if (!r || typeof r.x0 !== 'number') return;
      bctx.strokeStyle = 'rgba(255,40,60,.95)';
      bctx.strokeRect((r.x0 - crop.sx) * k, (r.y0 - crop.sy) * k, (r.x1 - r.x0) * k, (r.y1 - r.y0) * k);
      bctx.fillStyle = 'rgba(255,40,60,.95)';
      bctx.fillText(name, (r.x0 - crop.sx) * k + 2, (r.y0 - crop.sy) * k + 12);
    });
    bctx.restore();
  }

  const actx = els.cvAfter.getContext('2d');
  actx.clearRect(0, 0, cw, chh);
  actx.imageSmoothingQuality = 'high';
  actx.drawImage(afterCanvas(), crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, cw, chh);

  applyClip();
}

function applyClip() {
  const v = S.clip;
  els.cvAfter.style.clipPath = `inset(0 0 0 ${100 - v}%)`;
  els.compareHandle.style.left = v + '%';
  els.compareHandle.style.opacity = (v > 2 && v < 98) ? 1 : 0;
  els.tagLeft.style.opacity = v < 45 ? 1 : 0.3;
  els.tagRight.style.opacity = v > 55 ? 1 : 0.3;
  els.compareRange.value = String(Math.round(v));
  els.viewChip.textContent = v >= 98 ? '시술 후 (시뮬레이션)' : v <= 2 ? '원본 사진' : '비포 · 애프터';
  els.viewChip.classList.toggle('show', true);
}

function animateClip(to) {
  const from = S.clip;
  if (Math.abs(to - from) < 1) return;
  const t0 = performance.now(), dur = 340;
  const step = (now) => {
    const t = clamp((now - t0) / dur, 0, 1);
    const e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    S.clip = lerp(from, to, e);
    applyClip();
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ── 8. 결과 렌더 ── */
function notesFor(key, score) {
  const T = {
    forehead: [
      [80, '이마·미간의 주름 대비가 적고 결이 고른 편이에요.'],
      [65, '표정 지을 때 이마·미간에 주름이 남는 편이에요.'],
      [50, '이마 가로 주름과 미간 결이 눈에 띄기 시작했어요.'],
      [0, '이마·미간 주름이 깊게 자리 잡은 편이에요.']
    ],
    eye: [
      [80, '눈밑 그늘과 눈가 잔주름이 적어 맑은 편이에요.'],
      [65, '눈밑에 옅은 그늘이 있고 눈가 결이 조금 보여요.'],
      [50, '눈밑 그늘과 눈가 잔주름이 눈에 띄는 편이에요.'],
      [0, '눈밑 그늘·잔주름이 또렷해 피곤해 보일 수 있어요.']
    ],
    cheek: [
      [80, '팔자 그늘과 볼 결이 매끈한 편이에요.'],
      [65, '팔자 부근에 옅은 그늘이 생기기 시작했어요.'],
      [50, '팔자 그늘과 볼 결이 눈에 띄어요.'],
      [0, '팔자 그늘이 깊고 볼 결이 거칠게 보여요.']
    ],
    jaw: [
      [80, '턱선 윤곽이 또렷하고 아랫얼굴이 슬림한 편이에요.'],
      [65, '턱선이 부드러워지고 있어요.'],
      [50, '턱선 윤곽이 흐려지고 아랫볼이 처지는 편이에요.'],
      [0, '턱선이 무너지고 아랫볼 처짐이 뚜렷해요.']
    ]
  }[key];
  for (const [th, text] of T) if (score >= th) return text;
  return T[T.length - 1][1];
}
const toneOf = (s) => s >= 78 ? 'good' : s >= 58 ? 'warn' : 'low';

function renderRegions(scores) {
  els.regions.innerHTML = '';
  Object.keys(REGION_INFO).forEach(key => {
    const info = REGION_INFO[key];
    const score = Math.round(scores[key]);
    const li = document.createElement('li');
    li.className = 'region-item';
    li.innerHTML = `
      <div class="region">
        <div class="region-name">${info.name}<small>${info.sub}</small></div>
        <div class="region-bar"><i data-tone="${toneOf(score)}"></i></div>
        <div class="region-score">${score}<small>/100</small></div>
      </div>
      <p class="region-find">${notesFor(key, score)}</p>`;
    els.regions.appendChild(li);
    requestAnimationFrame(() => { li.querySelector('i').style.width = score + '%'; });
  });
}

function projectedScores() {
  const s = { ...S.scores };
  const none = !Object.values(S.toggles).some(Boolean);
  Object.entries(TOGGLES).forEach(([key, def]) => {
    if (!none && !S.toggles[key]) return;
    Object.entries(def.gain).forEach(([region, gain]) => {
      s[region] = clamp(s[region] + gain, 15, 98);
    });
  });
  return s;
}

function updateAges() {
  const base = ageFrom(overall(S.scores));
  S.baseAge = base;
  const proj = projectedScores();
  const care = ageFrom(overall(proj));
  els.ageNow.textContent = base;
  els.ageCare.textContent = care;
  const d = care - base;
  els.ageCareDelta.textContent = d === 0 ? '변화 없음' : `${d}세`;
  els.ageCareDelta.style.color = d < 0 ? 'var(--rose)' : 'var(--muted-2)';

  document.querySelectorAll('.toggle').forEach(btn => {
    const key = btn.dataset.key;
    const s2 = { ...S.scores };
    Object.entries(TOGGLES[key].gain).forEach(([r, g]) => { s2[r] = clamp(s2[r] + g, 15, 98); });
    const eff = Math.min(0, ageFrom(overall(s2)) - base);
    btn.querySelector('.toggle-effect b').textContent = String(eff);
  });

  const chips = Object.entries(S.toggles).filter(([, v]) => v).map(([k]) => TOGGLES[k].label);
  if (chips.length) {
    els.careChips.innerHTML = chips.map(c => `<span>${c}</span>`).join('');
    els.careNote.textContent = '선택한 가정을 모두 적용한 예상치입니다. 실제 결과는 시술·개인차에 따라 달라집니다.';
  } else {
    els.careChips.innerHTML = '<span class="empty">추천 조합 3가지 기준</span>';
    els.careNote.textContent = '아래 토글을 켜면 내가 고른 조합만 반영해 다시 계산합니다. 사진을 누르면 시술 후 모습으로 바뀝니다.';
  }

  renderActualAge();
}

function renderActualAge() {
  const el = els.ageVsActual;
  if (!S.actualAge) { el.hidden = true; return; }
  const diff = S.baseAge - S.actualAge;
  el.hidden = false;
  el.classList.toggle('up', diff > 0);
  if (diff <= -2) el.textContent = `실제 나이 ${S.actualAge}세보다 ${-diff}세 어려 보이는 얼굴이에요.`;
  else if (diff >= 2) el.textContent = `실제 나이 ${S.actualAge}세보다 ${diff}세 성숙해 보여요.`;
  else el.textContent = `실제 나이 ${S.actualAge}세와 거의 같은 또래로 보여요.`;
}

function renderRoutine(scores) {
  const weakest = Object.entries(scores).sort((a, b) => a[1] - b[1]).slice(0, 2).map(([k]) => k);
  const cards = [];
  const push = (tag, title, body) => cards.push({ tag, title, body });

  push('AM', '순한 세안 + 보습', '미지근한 물로 짧게 씻고 세안 후 3분 안에 보습제를 올려요. 아부다비·두바이는 실내 냉방으로 건조해지기 쉬워요.');
  push('AM', '자외선 차단', 'SPF50·PA++++를 얼굴 전체에 충분히. 실내 창가와 차 안에서도 자외선은 들어옵니다.');
  if (weakest.includes('eye')) push('EYE', '눈가 집중 케어', '카페인·펩타이드 아이크림을 아랫눈꺼풀에 얇게. 아침 냉찜질 3분이 그늘 완화에 도움이 돼요.');
  if (weakest.includes('forehead')) push('PM', '레티놀은 천천히', '레티놀 0.1~0.3%를 주 2회부터, 보습제 다음 단계로. 자외선 차단을 함께 할 때만 쓰세요.');
  if (weakest.includes('cheek') || weakest.includes('jaw')) push('PM', '볼륨·탄력 관리', '나이아신아마이드·펩타이드 세럼을 팔자·볼에. 수면과 자세(높은 베개 피하기)가 먼저예요.');
  push('LIFE', '수분·나트륨·수면', '물 1.5~2L, 짠 음식과 늦은 음주는 다음 날 눈밑 붓기로 나타나요. 7시간 수면이 가장 값싼 관리예요.');

  els.routineGrid.innerHTML = cards.slice(0, 4).map(c => `
    <article class="routine-card">
      <h4><span>${c.tag}</span>${c.title}</h4>
      <p>${c.body}</p>
    </article>`).join('');
}

/* ── 9. 결과 카드 ── */
function buildCard() {
  const cw = 1080, chh = 1350;
  const c = mkCanvas(cw, chh);
  const ctx = c.getContext('2d');
  const FONT = '"Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';

  const bg = ctx.createLinearGradient(0, 0, cw, chh);
  bg.addColorStop(0, '#fdf8f3'); bg.addColorStop(.55, '#faf3ec'); bg.addColorStop(1, '#f7ece8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cw, chh);

  ctx.fillStyle = '#a95a72';
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText('얼굴나이 랩', 68, 92);
  ctx.fillStyle = '#938a8f';
  ctx.font = `600 19px ${FONT}`;
  ctx.fillText('외관 나이 리포트 · FACE AGE REPORT', 68, 124);

  const crop = faceCrop(S.src, S.face, 960 / 620);
  ctx.save();
  roundRect(ctx, 60, 164, 960, 620, 34);
  ctx.clip();
  ctx.fillStyle = '#e8e0d8';
  ctx.fillRect(60, 164, 960, 620);
  ctx.drawImage(afterCanvas(), crop.sx, crop.sy, crop.sw, crop.sh, 60, 164, 960, 620);
  ctx.restore();

  ctx.fillStyle = 'rgba(24,20,22,.55)';
  roundRect(ctx, 84, 730, 178, 40, 20);
  ctx.fill();
  ctx.fillStyle = '#fffdf9';
  ctx.font = `700 18px ${FONT}`;
  ctx.fillText('시뮬레이션', 106, 757);

  const proj = projectedScores();
  const base = ageFrom(overall(S.scores));
  const care = ageFrom(overall(proj));

  ctx.fillStyle = '#938a8f';
  ctx.font = `600 21px ${FONT}`;
  ctx.fillText('추정 외관 나이', 68, 858);
  ctx.fillText('맞춤 케어 적용 시', 566, 858);

  ctx.font = `750 94px ${FONT}`;
  ctx.fillStyle = '#1d1a1c';
  const wBase = ctx.measureText(String(base)).width;
  ctx.fillText(String(base), 64, 954);
  ctx.fillStyle = '#6d6569';
  ctx.font = `600 24px ${FONT}`;
  ctx.fillText('세', 64 + wBase + 10, 950);

  ctx.font = `750 94px ${FONT}`;
  ctx.fillStyle = '#a95a72';
  const wCare = ctx.measureText(String(care)).width;
  ctx.fillText(String(care), 562, 954);
  ctx.fillStyle = '#6d6569';
  ctx.font = `600 24px ${FONT}`;
  ctx.fillText('세', 562 + wCare + 10, 950);
  if (care < base) {
    ctx.fillStyle = '#a95a72';
    ctx.font = `650 26px ${FONT}`;
    ctx.fillText(`(${care - base})`, 562 + wCare + 44, 950);
  }

  const keys = Object.keys(REGION_INFO);
  const colors = { good: ['#a9c19f', '#7d9a72'], warn: ['#e4c08c', '#c99a58'], low: ['#e7b58f', '#c98095'] };
  keys.forEach((k, i) => {
    const y = 1036 + i * 54;
    const s = Math.round(S.scores[k]);
    const ps = Math.round(proj[k]);
    ctx.fillStyle = '#3a3438';
    ctx.font = `650 22px ${FONT}`;
    ctx.fillText(REGION_INFO[k].name, 68, y + 8);
    ctx.fillStyle = '#efe6de';
    roundRect(ctx, 268, y - 12, 556, 18, 9);
    ctx.fill();
    const [c1, c2] = colors[toneOf(s)];
    const grad = ctx.createLinearGradient(268, 0, 824, 0);
    grad.addColorStop(0, c1); grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    roundRect(ctx, 268, y - 12, Math.max(6, 556 * (s / 100)), 18, 9);
    ctx.fill();
    if (ps > s) {
      ctx.fillStyle = 'rgba(169,90,114,.5)';
      roundRect(ctx, 268 + 556 * (s / 100), y - 12, Math.max(4, 556 * ((ps - s) / 100)), 18, 9);
      ctx.fill();
    }
    ctx.fillStyle = '#1d1a1c';
    ctx.font = `700 23px ${FONT}`;
    ctx.fillText(String(s), 860, y + 8);
    if (ps > s) {
      ctx.fillStyle = '#a95a72';
      ctx.font = `650 19px ${FONT}`;
      ctx.fillText('→ ' + ps, 914, y + 8);
    }
  });

  const d = new Date();
  const dateStr = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  ctx.fillStyle = '#938a8f';
  ctx.font = `500 19px ${FONT}`;
  ctx.fillText(dateStr + ' · 사진은 브라우저 안에서만 처리됨 · 의료 진단 아님', 68, 1268);
  ctx.fillStyle = '#a95a72';
  ctx.font = `600 19px ${FONT}`;
  ctx.fillText('uae-desk.github.io/uae-guide/face-age', 68, 1302);

  return c;
}

function saveCard() {
  try {
    buildCard().toBlob(blob => {
      if (!blob) { els.saveNote.textContent = '카드를 만들지 못했어요. 다시 시도해 주세요.'; return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = '얼굴나이-리포트.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      els.saveNote.textContent = '결과 카드를 저장했어요. (사진은 서버로 전송되지 않았습니다)';
    }, 'image/png');
  } catch (e) {
    els.saveNote.textContent = '카드를 만들지 못했어요. 다시 시도해 주세요.';
  }
}

async function shareResult() {
  try {
    const blob = await new Promise(r => buildCard().toBlob(r, 'image/png'));
    const file = new File([blob], '얼굴나이-리포트.png', { type: 'image/png' });
    const text = `내 추정 외관 나이 ${ageFrom(overall(S.scores))}세 · 케어하면 ${ageFrom(overall(projectedScores()))}세`;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: '얼굴나이 랩', text });
      els.saveNote.textContent = '공유 창을 열었어요.';
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(location.href);
      els.saveNote.textContent = '링크를 복사했어요. 카드는 [결과 카드 저장]으로 받을 수 있어요.';
      return;
    }
    throw new Error('unsupported');
  } catch (e) {
    els.saveNote.textContent = '공유를 시작하지 못했어요. [결과 카드 저장]을 이용해 주세요.';
  }
}

/* ── 10. 흐름 ── */
function showStage(name) {
  els.stageLoad.hidden = name !== 'load';
  els.stageResult.hidden = name !== 'result';
}
function progress(p, title, sub) {
  els.loadBar.style.width = p + '%';
  if (title) els.loadTitle.textContent = title;
  if (sub) els.loadSub.textContent = sub;
}

async function analyze(img, opts = {}) {
  S.sample = !!opts.sample;
  showStage('load');
  els.loadRing.style.display = 'grid';
  progress(8, '사진을 불러오는 중…', '사진은 이 브라우저 안에서만 처리됩니다. 잠시만 기다려 주세요.');
  await tick(50);

  const canvasA = drawToSource(img);
  progress(24, '얼굴을 찾는 중…');

  let lm = null;
  try { lm = await detectLandmarks(canvasA); } catch (e) { lm = null; }

  let faceA, mode;
  if (lm) { faceA = faceBoxFromLandmarks(lm, canvasA.width, canvasA.height); mode = 'mesh'; }
  else {
    faceA = detectFaceBySkin(canvasA);
    mode = 'skin';
    if (!faceA) { const err = new Error('noface'); err.code = 'noface'; throw err; }
  }
  S.mode = mode;
  progress(48, '부위별 결을 계산하는 중…', mode === 'skin' ? '얼굴 인식이 어려워 간이 측정으로 분석합니다.' : '');

  const normed = normalizeToFace(canvasA, faceA);
  S.src = normed.canvas;
  S.face = normed.face;
  S.mask = buildSkinMask(S.src);
  S.rois = lm ? roisFromLandmarks(lm, S.src.width, S.src.height, S.face) : roisProportional(S.face);
  clampRois(S.rois, S.src.width, S.src.height);

  progress(70, '피부 결·그늘을 재는 중…');
  await tick(30);
  const px = prepPixels(S.src);
  px.maskW = S.mask.data;
  S.metrics = measure(px, S.rois);
  S.scores = scoresFromMetrics(S.metrics);
  S.baseAge = ageFrom(overall(S.scores));
  window.__faDebug = { mode, face: S.face, rois: S.rois, metrics: S.metrics, scores: S.scores, age: S.baseAge };

  progress(90, '외관 나이를 추정하는 중…');
  await tick(40);

  S.toggles = { botox: false, lifting: false, eye: false };
  S.actualAge = null;
  document.getElementById('actualAge').value = '';
  S.afterCache = null; S.afterKey = '';
  S.clip = 0;
  document.querySelectorAll('.toggle').forEach(b => b.setAttribute('aria-pressed', 'false'));
  els.modeChip.textContent = S.sample ? '예시 사진' : (mode === 'skin' ? '간이 측정' : '얼굴 인식');
  els.ageRange.textContent = '±3';

  renderRegions(S.scores);
  updateAges();
  renderRoutine(S.scores);
  showStage('result');
  requestAnimationFrame(() => { drawPreview(); applyClip(); });
  progress(100, '완료');
}

function showError(msg) {
  showStage('load');
  els.loadRing.style.display = 'none';
  els.loadTitle.textContent = '사진을 분석하지 못했어요';
  els.loadSub.innerHTML = msg + '<br><br>정면을 바라본 밝은 사진이면 더 정확합니다.';
  els.loadBar.style.width = '0%';
  let row = document.getElementById('retryRow');
  if (!row) {
    row = document.createElement('div');
    row.id = 'retryRow';
    row.style.cssText = 'display:flex;gap:8px;justify-content:center;margin-top:18px;flex-wrap:wrap';
    row.innerHTML = `<label class="btn btn-primary" for="fileAlbum" style="min-height:46px;padding:11px 18px;font-size:14px">다른 사진 선택</label>
      <button class="btn btn-ghost" type="button" id="btnRetrySample" style="min-height:46px;padding:11px 18px;font-size:14px">예시로 보기</button>`;
    els.loadSub.parentElement.appendChild(row);
    row.querySelector('#btnRetrySample').addEventListener('click', loadSample);
  }
  row.hidden = false;
}

async function loadSample() {
  try {
    showStage('load');
    els.loadRing.style.display = 'grid';
    const row = document.getElementById('retryRow');
    if (row) row.hidden = true;
    const res = await fetch('assets/sample.jpg', { cache: 'force-cache' });
    if (!res.ok) throw new Error('sample');
    const img = await loadImageFromBlob(await res.blob());
    await analyze(img, { sample: true });
  } catch (e) {
    showError('예시 사진을 불러오지 못했어요. 내 사진으로 시도해 주세요.');
  }
}

async function handleFile(file) {
  if (!file || S.busy) return;
  if (!/^image\//.test(file.type)) { showError('이미지 파일이 아니에요. JPG·PNG 사진을 선택해 주세요.'); return; }
  if (file.size > 25 * 1024 * 1024) { showError('사진 용량이 너무 커요. 25MB 이하 사진을 선택해 주세요.'); return; }
  S.busy = true;
  try {
    const row = document.getElementById('retryRow');
    if (row) row.hidden = true;
    const img = await loadImageFromBlob(file);
    await analyze(img);
  } catch (e) {
    if (e && e.code === 'noface') showError('사진에서 얼굴을 찾지 못했어요.');
    else showError('사진을 읽지 못했어요. 다른 사진으로 시도해 주세요.');
  } finally {
    S.busy = false;
  }
}

function setAllToggles(on) {
  S.toggles = { botox: on, lifting: on, eye: on };
  document.querySelectorAll('.toggle').forEach(b => b.setAttribute('aria-pressed', String(on)));
  S.afterCache = null; S.afterKey = '';
  updateAges();
  drawPreview();
}

function ensureCare() {
  if (Object.values(S.toggles).some(Boolean)) return;
  setAllToggles(true);
}

/* ── 11. 이벤트 ── */
function bind() {
  els.stageLoad = document.getElementById('stageLoad');
  els.stageResult = document.getElementById('stageResult');
  els.loadTitle = document.getElementById('loadTitle');
  els.loadSub = document.getElementById('loadSub');
  els.loadBar = document.getElementById('loadBar');
  els.loadRing = document.querySelector('.load-ring');
  els.compareFrame = document.getElementById('compareFrame');
  els.cvBefore = document.getElementById('cvBefore');
  els.cvAfter = document.getElementById('cvAfter');
  els.compareHandle = document.getElementById('compareHandle');
  els.compareRange = document.getElementById('compareRange');
  els.tagLeft = document.querySelector('.compare-tag.left');
  els.tagRight = document.querySelector('.compare-tag.right');
  els.ageNow = document.getElementById('ageNow');
  els.ageCare = document.getElementById('ageCare');
  els.ageCareDelta = document.getElementById('ageCareDelta');
  els.ageRange = document.getElementById('ageRange');
  els.ageVsActual = document.getElementById('ageVsActual');
  els.careChips = document.getElementById('careChips');
  els.careNote = document.getElementById('careNote');
  els.regions = document.getElementById('regions');
  els.routineGrid = document.getElementById('routineGrid');
  els.modeChip = document.getElementById('modeChip');
  els.saveNote = document.getElementById('saveNote');

  els.viewChip = document.createElement('span');
  els.viewChip.className = 'view-chip';
  els.viewChip.setAttribute('aria-hidden', 'true');
  els.compareFrame.appendChild(els.viewChip);

  ['fileCamera', 'fileAlbum'].forEach(id => {
    document.getElementById(id).addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      handleFile(f);
      e.target.value = '';
    });
  });

  document.getElementById('btnSample').addEventListener('click', loadSample);

  document.getElementById('toggles').addEventListener('click', (e) => {
    const btn = e.target.closest('.toggle');
    if (!btn) return;
    const key = btn.dataset.key;
    S.toggles[key] = !S.toggles[key];
    btn.setAttribute('aria-pressed', String(S.toggles[key]));
    S.afterCache = null; S.afterKey = '';
    updateAges();
    drawPreview();
    animateClip(Object.values(S.toggles).some(Boolean) ? 100 : 0);
  });

  // 사진을 누르면 시술 전 ↔ 후 전환
  els.compareFrame.setAttribute('role', 'button');
  els.compareFrame.setAttribute('tabindex', '0');
  els.compareFrame.setAttribute('aria-label', '사진을 눌러 시술 전과 후를 비교합니다');
  els.compareFrame.addEventListener('click', () => {
    if (!S.src) return;
    if (S.clip >= 98) { animateClip(0); return; }
    ensureCare();
    animateClip(100);
  });
  els.compareFrame.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.compareFrame.click(); }
  });

  els.compareRange.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (v > 2) ensureCare();
    S.clip = v;
    applyClip();
  });

  document.getElementById('btnSave').addEventListener('click', saveCard);
  document.getElementById('btnShare').addEventListener('click', shareResult);
  document.getElementById('btnAgain').addEventListener('click', () => document.getElementById('fileAlbum').click());

  const applyActual = () => {
    const v = Number(document.getElementById('actualAge').value);
    S.actualAge = (v >= 10 && v <= 99) ? Math.round(v) : null;
    renderActualAge();
  };
  document.getElementById('btnActualAge').addEventListener('click', applyActual);
  document.getElementById('actualAge').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') applyActual();
  });

  let rz;
  window.addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => { if (S.src) drawPreview(); }, 160);
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
else bind();
})();
