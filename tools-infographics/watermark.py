#!/usr/bin/env python3
"""Add a small 'uae-desk.com' watermark to the bottom margin of the infographic JPGs.

The footer band of each card (1080x1350) holds the source line on the left and the
UAE DESK wordmark on the right, and the text ends by y=1296. The band from y=1300 to
y=1321 is empty backdrop, so the watermark goes there, centred, small and faint.
Run with --dry to write previews next to the originals instead of overwriting.
"""
import io
import os
import sys

from PIL import Image, ImageDraw, ImageFont

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "infographics")
FONT = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
TEXT = "uae-desk.com"
SIZE = 15
TRACK = 2.0          # extra px between letters
COLOR = (206, 198, 180, 105)   # warm grey, ~40% over the dark backdrop
TOP = 1302           # first pixel row of the glyphs
QUALITY = 82


def draw_tracked(draw, text, font, x, y, tracking, fill):
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill)
        x += draw.textlength(ch, font=font) + tracking
    return x


def main():
    dry = "--dry" in sys.argv
    font = ImageFont.truetype(FONT, SIZE)
    probe = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    width = sum(probe.textlength(c, font=font) + TRACK for c in TEXT) - TRACK
    x = (1080 - width) / 2
    for name in sorted(os.listdir(SRC)):
        if not name.lower().endswith(".jpg"):
            continue
        path = os.path.join(SRC, name)
        base = Image.open(path).convert("RGB")
        layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
        draw_tracked(ImageDraw.Draw(layer), TEXT, font, x, TOP, TRACK, COLOR)
        out = Image.alpha_composite(base.convert("RGBA"), layer).convert("RGB")
        if dry:
            dst = os.path.join(SRC, "..", "tmp-wm", "prev-" + name)
            buf = io.BytesIO()
            out.save(buf, "JPEG", quality=QUALITY, optimize=True, progressive=True)
            with open(dst, "wb") as fh:
                fh.write(buf.getvalue())
            print("preview", dst, len(buf.getvalue()) // 1024, "KB  (orig",
                  os.path.getsize(path) // 1024, "KB)")
        else:
            buf = io.BytesIO()
            out.save(buf, "JPEG", quality=QUALITY, optimize=True, progressive=True)
            if len(buf.getvalue()) > os.path.getsize(path):
                # never store a heavier file than the one already live
                buf = io.BytesIO()
                out.save(buf, "JPEG", quality=QUALITY - 4, optimize=True, progressive=True)
            with open(path, "wb") as fh:
                fh.write(buf.getvalue())
            print("written", name, len(buf.getvalue()) // 1024, "KB")


if __name__ == "__main__":
    main()
