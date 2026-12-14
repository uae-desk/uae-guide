#!/usr/bin/env python3
"""Replace the retired footer address (uae-desk.github.io/uae-guide) with uae-desk.com,
and drop the duplicate small centred watermark that watermark.py added.

For each card:
  1. the old address block is erased with a smooth quadratic background model fitted
     from the ring of clean pixels around the block (+ matching grain), so the backdrop
     gradient stays continuous;
  2. "uae-desk.com" is rendered in the same serif, size, colour and letter-spacing as
     the line it replaces, right-aligned to the old right edge and sitting on the old
     baseline;
  3. the faint centred "uae-desk.com" watermark at y=1305..1315 (now duplicated by the
     footer line) is erased the same way.

Run with --dry to write previews into tmp-fix/ instead of overwriting the originals.
"""
import io
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "infographics")
FONT = "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf"
NEW = "uae-desk.com"
SIZE = 13
COLOR = (145, 155, 150)
TRACK = {"latin": -0.08, "kr": 2.2}   # kr cards letterspace the address line wider
SS = 4                                 # supersampling factor for the glyphs
QUALITY = 84

# erase boxes per set: (x0, y0, x1, y1) exclusive, plus the clean source strip used to
# carry that row's own brightness (the card backdrop has a 3px horizontal line texture)
BOX = {
    "latin": dict(addr=(790, 1252, 1012, 1275), strip=(770, 800), base=1267, right=1002),
    "kr":    dict(addr=(762, 1249, 1012, 1272), strip=(752, 784), base=1263, right=1002),
}
WM_BOX = (462, 1298, 618, 1320)
WM_STRIP = (425, 455)


def background_fill(arr, box, strip, pad=16, iters=3):
    """Cover `box` with backdrop that keeps the card's own horizontal line texture.

    The horizontal gradient across the card is fitted (quadratic in x) to the clean
    ring around the box; each covered row then takes the exact brightness of a clean
    strip of that same row, so the 3px line pattern continues through the patch.
    """
    h, w = arr.shape[:2]
    x0, y0, x1, y1 = box
    sx0, sx1 = strip
    wx0, wy0 = max(0, min(x0, sx0) - pad), max(0, y0 - pad)
    wx1, wy1 = min(w, x1 + pad), min(h, y1 + pad)
    win = arr[wy0:wy1, wx0:wx1].astype(float)

    ys, xs = np.mgrid[wy0:wy1, wx0:wx1]
    xc = (xs - x0).astype(float)
    X = np.stack([np.ones_like(xc), xc, xc ** 2], axis=-1)
    Xf = X.reshape(-1, 3)
    V = win.reshape(-1, win.shape[2])

    inside = np.zeros(xs.shape, bool)
    inside[max(0, y0 - wy0):min(wy1, y1) - wy0,
           max(0, sx0 - wx0):min(wx1, sx1) - wx0] = False   # strip stays usable
    inside[max(0, y0 - wy0):min(wy1, y1) - wy0,
           max(0, x0 - wx0):min(wx1, x1) - wx0] = True
    keep = ~inside.reshape(-1)

    coef = None
    for _ in range(iters):
        if keep.sum() < 40:
            break
        coef, *_ = np.linalg.lstsq(Xf[keep], V[keep], rcond=None)
        resid = np.abs(V - Xf @ coef).mean(axis=1)
        keep = (~inside.reshape(-1)) & (resid < max(5.0, np.percentile(resid[keep], 80)))
    slope = (Xf @ coef).reshape(win.shape)

    out = arr.copy().astype(float)
    rng = np.random.default_rng(7)
    xmid = (sx0 + sx1) // 2
    ref = slope[:, xmid - wx0, :]
    for y in range(y0, y1):
        delta = np.median(arr[y, sx0:sx1], axis=0) - ref[y - wy0]
        row = slope[y - wy0] + delta
        row = row + rng.normal(0.0, 1.0, row.shape) * 1.0
        out[y, x0:x1] = np.clip(row[x0 - wx0:x1 - wx0], 0, 255)
    return out


def render_text(text, size, track, ss=SS):
    """Return an (alpha, bbox) pair for letter-spaced text, supersampled then shrunk."""
    f = ImageFont.truetype(FONT, size * ss)
    probe = ImageDraw.Draw(Image.new("L", (4, 4)))
    widths = [probe.textlength(c, font=f) for c in text]
    total = sum(widths) + track * ss * (len(text) - 1)
    W = int(total) + 4 * ss
    H = size * ss * 2
    im = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(im)
    x = 2.0 * ss
    for ch, cw in zip(text, widths):
        d.text((x, 2 * ss), ch, font=f, fill=255)
        x += cw + track * ss
    im = im.resize((max(1, W // ss), max(1, H // ss)), Image.LANCZOS)
    a = np.asarray(im).astype(float) / 255.0
    ys, xs = np.where(a > 0.06)
    return a, (ys.min(), ys.max(), xs.min(), xs.max())


def main():
    dry = "--dry" in sys.argv
    outdir = os.path.join(SRC, "..", "tmp-fix")
    os.makedirs(outdir, exist_ok=True)
    os.makedirs(os.path.join(outdir, "crops"), exist_ok=True)

    for name in sorted(os.listdir(SRC)):
        if not name.lower().endswith(".jpg"):
            continue
        kind = "kr" if name.startswith("kr-") else "latin"
        cfg = BOX[kind]
        path = os.path.join(SRC, name)
        base = Image.open(path).convert("RGB")
        arr = np.asarray(base).astype(float)

        # 1) erase old footer address and the duplicate centred watermark
        arr = background_fill(arr, cfg["addr"], cfg["strip"])
        arr = background_fill(arr, WM_BOX, WM_STRIP, pad=12)

        # 2) draw uae-desk.com on the old baseline, right edge on the old right edge
        alpha, bb = render_text(NEW, SIZE, TRACK[kind])
        ay0, ay1, ax0, ax1 = bb
        glyph = alpha[ay0:ay1 + 1, ax0:ax1 + 1]
        gh, gw = glyph.shape
        top = cfg["base"] + 1 - gh      # bottom row of the glyphs lands on the baseline row
        left = cfg["right"] - gw
        region = arr[top:top + gh, left:left + gw]
        col = np.array(COLOR, dtype=float)
        arr[top:top + gh, left:left + gw] = (region * (1 - glyph[..., None])
                                             + col[None, None, :] * glyph[..., None])

        out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

        # 3) save
        buf = io.BytesIO()
        out.save(buf, "JPEG", quality=QUALITY, optimize=True, progressive=True)
        if len(buf.getvalue()) > os.path.getsize(path):
            buf = io.BytesIO()
            out.save(buf, "JPEG", quality=QUALITY - 4, optimize=True, progressive=True)
        if dry:
            dst = os.path.join(outdir, "prev-" + name)
            with open(dst, "wb") as fh:
                fh.write(buf.getvalue())
        else:
            with open(path, "wb") as fh:
                fh.write(buf.getvalue())
            dst = os.path.join(outdir, "crops", name)

        # crop of the edited footer for eyeballing
        out.crop((0, 1230, 1080, 1350)).resize((1080 * 2, 240), Image.LANCZOS).save(
            os.path.join(outdir, "crops", "foot-" + name))
        print("done", name, len(buf.getvalue()) // 1024, "KB")


if __name__ == "__main__":
    main()
