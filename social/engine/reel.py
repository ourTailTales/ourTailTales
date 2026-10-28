#!/usr/bin/env python3
"""Render an ourTailTales reel from a JSON spec.

    python3 -I social/engine/reel.py social/reels/<id>/spec.json

Writes to social/out/<id>/ (gitignored):
    <id>.mp4           with the royalty-free music bed baked in (safe to post as-is)
    <id>-no-music.mp4  same edit, silent, for adding a trending sound in the app
    <id>-cover.jpg     cover frame (title kept in the centre band for the grid crop)
    <id>-sheet.jpg     contact sheet, two frames a second, for checking the edit

Paths in a spec are relative to the repository root. See social/PLAYBOOK.md for the
spec format and the brand rules every reel follows.
"""

import json
import math
import os
import subprocess
import sys
import urllib.request

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ENGINE = os.path.join(ROOT, "social", "engine")
W, H = 1080, 1920
FPS = 30

# Instagram covers the top ~220px (header) and bottom ~20% (caption, buttons), and the
# right edge carries the like/comment/share column. Text stays inside this box.
SAFE = {"top": 230, "bottom": H - 400, "left": 90, "right": W - 150}

# docs/BRAND_GUIDELINES.md (rose & floral scrapbook palette, Oct 2026). The legacy
# names map onto their replacements the same way the site's CSS tokens do.
BRAND = {
    "rose": "#B83F62",
    "rose-deep": "#9C3352",
    "blush-wash": "#FBEAE6",
    "peony": "#D77A8A",
    "blush": "#F4C7C3",
    "peach": "#F6CDB0",
    "coral": "#E0806C",
    "sage": "#B4C8A6",
    "leaf": "#7E9F78",
    "lilac": "#B9A3DA",
    "butter": "#F2D27E",
    "sky": "#9CB9E3",
    "ink": "#3B2A31",
    "ink-soft": "#6A4C57",
    "cream": "#FCF7F2",
    "card": "#FFFDF9",
    "cloud": "#FFF8F4",
    "white": "#FFFFFF",
    # legacy
    "periwinkle": "#B83F62",
    "periwinkle-deep": "#9C3352",
    "periwinkle-wash": "#FBEAE6",
    "memory-blue": "#DCE6F5",
    "lavender": "#E9E0F5",
    "petal": "#F4C7C3",
}

FONTS = {
    "merienda": "public/fonts/Merienda-Bold.ttf",
    "merienda-regular": "public/fonts/Merienda-Regular.ttf",
    "caveat": "public/fonts/Caveat-Bold.ttf",
    "caveat-semibold": "public/fonts/Caveat-SemiBold.ttf",
    "cormorant": "public/fonts/CormorantGaramond-SemiBold.ttf",
    "cormorant-italic": "public/fonts/CormorantGaramond-MediumItalic.ttf",
    "inter": "/usr/share/fonts/opentype/inter/Inter-Medium.otf",
    "inter-semibold": "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf",
    # native-looking reel text (white with a dark outline), the way creators caption
    "inter-black": "/usr/share/fonts/opentype/inter/Inter-Black.otf",
    "inter-extrabold": "/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf",
}


def color(c, alpha=255):
    """Brand token name, #RRGGBB or #RRGGBBAA -> RGBA tuple."""
    c = BRAND.get(c, c).lstrip("#")
    r, g, b = (int(c[i:i + 2], 16) for i in (0, 2, 4))
    a = int(c[6:8], 16) if len(c) == 8 else alpha
    return (r, g, b, a)


def font(name, size):
    path = FONTS.get(name, name)
    if not os.path.isabs(path):
        path = os.path.join(ROOT, path)
    return ImageFont.truetype(path, size)


def ease(t):
    t = max(0.0, min(1.0, t))
    return 1 - (1 - t) ** 3


def ease_io(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


_images = {}


def load(src, crop=None):
    key = (src, tuple(crop) if crop else None)
    if key not in _images:
        path = os.path.join(ROOT, src)
        if path.lower().endswith((".heic", ".heif")):
            from pillow_heif import register_heif_opener  # pip install pillow-heif
            register_heif_opener()
        # phone photos store their rotation in EXIF
        im = ImageOps.exif_transpose(Image.open(path)).convert("RGBA")
        if crop:
            im = im.crop(tuple(crop))
        _images[key] = im
    return _images[key]


# ---------------------------------------------------------------- backgrounds

def draw_full(canvas, el, t, dur):
    """Full-bleed image, slow push from zoom[0] to zoom[1] around focus."""
    im = load(el["src"], el.get("crop"))
    z = lerp(*el.get("zoom", [1.0, 1.08]), ease_io(t / dur))
    fx, fy = el.get("focus", [0.5, 0.5])
    scale = max(W / im.width, H / im.height) * z
    cw, ch = W / scale, H / scale
    x0 = min(max(fx * im.width - cw / 2, 0), im.width - cw)
    y0 = min(max(fy * im.height - ch / 2, 0), im.height - ch)
    frame = im.transform((W, H), Image.Transform.EXTENT, (x0, y0, x0 + cw, y0 + ch),
                         Image.Resampling.BICUBIC)
    canvas.alpha_composite(punch(frame, el, t))
    draw_scrim(canvas, el)


def draw_scrim(canvas, el):
    """Soft vertical gradient so text over a photo or clip stays readable."""
    scrim = el.get("scrim")
    if not scrim:
        return
    grad = Image.new("L", (1, H))
    top, bottom = scrim.get("top", 0), scrim.get("bottom", 0)
    for y in range(H):
        f = y / H
        a = top * max(0, 1 - f / 0.45) + bottom * max(0, (f - 0.55) / 0.45)
        grad.putpixel((0, y), int(min(255, a * 255)))
    layer = Image.new("RGBA", (W, H), color(scrim.get("color", "ink")))
    layer.putalpha(grad.resize((W, H)))
    canvas.alpha_composite(layer)


class ClipReader:
    """Streams a video clip's frames, cover-fitted to 9:16, at 30 fps from `start`.
    Frames are only ever asked for in order, so one ffmpeg process per layer does."""

    def __init__(self, el):
        vf = (f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}"
              f":(iw-{W})*{el.get('focus', [0.5, 0.5])[0]}:(ih-{H})*{el.get('focus', [0.5, 0.5])[1]},"
              f"setpts=PTS/{el.get('speed', 1.0)},fps={FPS}")
        self.proc = subprocess.Popen(
            ["ffmpeg", "-loglevel", "error", "-ss", str(el.get("start", 0)), "-i",
             os.path.join(ROOT, el["src"]), "-vf", vf, "-an", "-f", "rawvideo",
             "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        self.idx, self.frame = -1, Image.new("RGBA", (W, H), color("ink"))

    def get(self, k):
        while self.idx < k:
            buf = self.proc.stdout.read(W * H * 3)
            if len(buf) < W * H * 3:  # clip ran out: hold the last frame
                self.idx = k
                break
            self.frame = Image.frombytes("RGB", (W, H), buf).convert("RGBA")
            self.idx += 1
        return self.frame


_clips = {}


def draw_clip(canvas, el, t, dur):
    """A video clip from social/footage, full-bleed. `start` is where in the source to
    begin; `speed` < 1 is slow motion. Keep `start + dur * speed` inside the clip."""
    key = json.dumps(el, sort_keys=True)
    if key not in _clips:
        _clips[key] = ClipReader(el)
    canvas.alpha_composite(punch(_clips[key].get(round(t * FPS)), el, t))
    draw_scrim(canvas, el)


def punch(frame, el, t):
    """Quick zoom settle right after a cut (`punch`: extra scale, e.g. 0.08)."""
    p = el.get("punch", 0) * (1 - ease(t / 0.3))
    if p <= 0.002:
        return frame
    w, h = round(W * (1 + p)), round(H * (1 + p))
    big = frame.resize((w, h), Image.Resampling.BILINEAR)
    return big.crop(((w - W) // 2, (h - H) // 2, (w - W) // 2 + W, (h - H) // 2 + H))


_cards = {}


def print_card(el):
    """A photo treated as a print: white border, deep polaroid edge, optional washi tape
    and handwritten caption. Rendered once, flat (rotation happens per frame)."""
    key = json.dumps(el, sort_keys=True)
    if key in _cards:
        return _cards[key]
    im = load(el["src"], el.get("crop"))
    w = el.get("w", 820)
    photo = im.resize((w, round(im.height * w / im.width)), Image.Resampling.LANCZOS)
    border = el.get("border", 26)
    foot = el.get("foot", 120 if el.get("caption") else border)
    card = Image.new("RGBA", (w + 2 * border, photo.height + border + foot), color("white"))
    card.alpha_composite(photo, (border, border))
    if el.get("caption"):
        f = font("caveat", el.get("caption_size", 64))
        d = ImageDraw.Draw(card)
        d.text((card.width / 2, photo.height + border + foot / 2), el["caption"], font=f,
               fill=color(el.get("caption_color", "ink")), anchor="mm")
    pad = 60
    out = Image.new("RGBA", (card.width + 2 * pad, card.height + 2 * pad), (0, 0, 0, 0))
    shadow = Image.new("RGBA", out.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rectangle(
        [pad + 6, pad + 14, pad + card.width + 6, pad + card.height + 14], fill=(37, 42, 58, 70))
    out.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(18)))
    out.alpha_composite(card, (pad, pad))
    if el.get("tape"):
        tape = Image.new("RGBA", (230, 64), color(el["tape"], 200))
        tape = tape.rotate(-6, expand=True, resample=Image.Resampling.BICUBIC)
        out.alpha_composite(tape, (out.width // 2 - tape.width // 2, pad - tape.height // 2))
    _cards[key] = out
    return out


def draw_print(canvas, el, t, dur):
    card = print_card(el)
    t_in = el.get("in", 0.0)
    if t < t_in:
        return
    k = ease((t - t_in) / el.get("enter", 0.55))
    drift = ease_io((t - t_in) / max(0.01, dur - t_in))
    s = lerp(*el.get("scale", [1.0, 1.04]), drift) * lerp(0.92, 1.0, k)
    angle = el.get("tilt", -2.0) + lerp(el.get("spin", 1.5), 0, k)
    img = card.resize((round(card.width * s), round(card.height * s)), Image.Resampling.BICUBIC)
    img = img.rotate(angle, expand=True, resample=Image.Resampling.BICUBIC)
    if k < 1:
        a = img.getchannel("A").point(lambda v: int(v * k))
        img.putalpha(a)
    cx = el.get("x", 0.5) * W
    cy = el.get("y", 0.5) * H + lerp(80, 0, k)
    canvas.alpha_composite(img, (round(cx - img.width / 2), round(cy - img.height / 2)))


def draw_scrap(canvas, el, t, dur):
    """Flat pale paper scrap from the palette, tucked behind a print."""
    w, h = el.get("w", 700), el.get("h", 500)
    scrap = Image.new("RGBA", (w, h), color(el.get("color", "lavender")))
    scrap = scrap.rotate(el.get("tilt", 4), expand=True, resample=Image.Resampling.BICUBIC)
    canvas.alpha_composite(scrap, (round(el.get("x", 0.5) * W - scrap.width / 2),
                                   round(el.get("y", 0.5) * H - scrap.height / 2)))


def draw_logo(canvas, el, t, dur):
    t_in = el.get("in", 0.0)
    if t < t_in:
        return
    k = ease((t - t_in) / 0.5)
    im = load(el.get("src", "public/branding/logo-512.png"))
    w = el.get("w", 300)
    img = im.resize((w, round(im.height * w / im.width)), Image.Resampling.LANCZOS)
    img.putalpha(img.getchannel("A").point(lambda v: int(v * k)))
    canvas.alpha_composite(img, (round(el.get("x", 0.5) * W - w / 2),
                                 round(el.get("y", 0.4) * H - img.height / 2 + lerp(30, 0, k))))


def draw_bar(canvas, el, t, dur):
    """Progress bar that fills from `from` to `to` percent (the "loading" trend), with the
    live percentage beside it in native-style type."""
    k = ease_io(t / el.get("fill", dur * 0.85))
    pct = lerp(el.get("from", 0), el.get("to", 100), k)
    w, h = el.get("w", 640), el.get("h", 30)
    label_w = 170
    x0 = round((W - w - label_w) / 2)
    y0 = round(el.get("y", 0.26) * H)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.rounded_rectangle([x0 - 5, y0 - 5, x0 + w + 5, y0 + h + 5], radius=h, fill=(0, 0, 0, 255))
    d.rounded_rectangle([x0, y0, x0 + w, y0 + h], radius=h, fill=color(el.get("track", "#FFFFFF55")))
    fw = max(h, round(w * pct / 100))
    d.rounded_rectangle([x0, y0, x0 + fw, y0 + h], radius=h, fill=color(el.get("color", "periwinkle")))
    f = font("inter-black", el.get("size", 56))
    d.text((x0 + w + 24, y0 + h / 2), f"{int(pct)}%", font=f, fill=color("white"), anchor="lm",
           stroke_width=6, stroke_fill=(0, 0, 0, 255))
    canvas.alpha_composite(layer)


# ---------------------------------------------------------------------- text

_layouts = {}


def layout(el):
    """Wrap text into lines of words within maxw. Returns (font, lines, line_h, block_h)."""
    key = json.dumps(el, sort_keys=True)
    if key in _layouts:
        return _layouts[key]
    f = font(el.get("font", "merienda"), el.get("size", 72))
    maxw = el.get("maxw", SAFE["right"] - SAFE["left"])
    space = f.getlength(" ")
    lines = []
    for para in el["text"].split("\n"):
        line, lw = [], 0.0
        for word in para.split(" "):
            ww = f.getlength(word)
            if line and lw + space + ww > maxw:
                lines.append((line, lw))
                line, lw = [], 0.0
            lw = lw + (space if line else 0) + ww
            line.append((word, ww))
        lines.append((line, lw))
    asc, desc = f.getmetrics()
    line_h = (asc + desc) * el.get("leading", 1.12)
    out = (f, lines, line_h, line_h * len(lines), space)
    _layouts[key] = out
    return out


def draw_text(canvas, el, t, dur):
    t_in, t_out = el.get("in", 0.0), el.get("out")
    if t < t_in or (t_out is not None and t > t_out + 0.3):
        return
    f, lines, line_h, block_h, space = layout(el)
    anim = el.get("anim", "rise")
    fade_out = 1.0 if t_out is None else 1 - ease((t - t_out) / 0.3)
    left_edge = SAFE["left"]
    right_edge = el.get("right", SAFE["right"])
    cx = el.get("x", (left_edge + right_edge) / 2 / W) * W
    align = el.get("align", "center")
    y = el.get("y", 0.3) * H
    if el.get("valign") == "center":
        y -= block_h / 2

    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    fill = color(el.get("color", "ink"))

    if el.get("box"):
        pad_x, pad_y = el.get("pad", [36, 22])
        widest = max(lw for _, lw in lines)
        bx0 = cx - widest / 2 - pad_x if align == "center" else left_edge - pad_x
        k = ease((t - t_in) / 0.35) * fade_out
        bc = color(el["box"])
        d.rounded_rectangle([bx0, y - pad_y, bx0 + widest + 2 * pad_x, y + block_h + pad_y],
                            radius=el.get("radius", 28), fill=bc[:3] + (int(bc[3] * k),))

    stagger = el.get("stagger", 0.11)
    cps = el.get("cps", 22)
    index = 0
    chars_before = 0
    for li, (words, lw) in enumerate(lines):
        x = cx - lw / 2 if align == "center" else left_edge
        ly = y + li * line_h
        for word, ww in words:
            if anim == "words":
                k = ease((t - t_in - index * stagger) / 0.28)
                dy = lerp(18, 0, k)
            elif anim == "type":
                shown = int((t - t_in) * cps) - chars_before
                k = 1.0 if shown > 0 else 0.0
                word = word[:max(0, shown)]
                dy = 0
            elif anim == "none":
                k, dy = 1.0, 0
            else:  # rise: the whole block fades up together
                k = ease((t - t_in) / 0.45)
                dy = lerp(28, 0, k)
            a = int(fill[3] * k * fade_out)
            if a > 0 and word:
                if el.get("shadow"):
                    d.text((x + 2, ly + dy + 3), word, font=f, fill=(20, 22, 32, int(a * 0.45)))
                stroke = el.get("stroke", 0)
                d.text((x, ly + dy), word, font=f, fill=fill[:3] + (a,), stroke_width=stroke,
                       stroke_fill=color(el.get("stroke_color", "#000000"))[:3] + (a,))
            x += ww + space
            index += 1
            chars_before += len(word) + 1
    if el.get("shadow"):
        # soften the drop shadow by compositing a blurred copy first
        canvas.alpha_composite(layer.filter(ImageFilter.GaussianBlur(0.6)))
    else:
        canvas.alpha_composite(layer)


DRAW = {"full": draw_full, "clip": draw_clip, "print": draw_print, "scrap": draw_scrap, "logo": draw_logo, "bar": draw_bar,
        "text": draw_text}


# -------------------------------------------------------------------- render

def scene_frame(scene, t):
    canvas = Image.new("RGBA", (W, H), color(scene.get("bg", "cream")))
    for el in scene.get("layers", []):
        DRAW[el["type"]](canvas, el, t, scene["dur"])
    return canvas


def timeline(spec):
    xf = spec.get("xfade", 0.35)
    starts, t = [], 0.0
    for s in spec["scenes"]:
        starts.append(t)
        t += s["dur"] - xf
    return starts, t + xf, xf


def frame_at(spec, starts, xf, t):
    scenes = spec["scenes"]
    i = max(j for j, s in enumerate(starts) if s <= t + 1e-9)
    cur = scene_frame(scenes[i], t - starts[i])
    if i > 0 and xf > 0 and t - starts[i] < xf:
        prev = scene_frame(scenes[i - 1], t - starts[i - 1])
        cur = Image.blend(prev, cur, ease_io((t - starts[i]) / xf))
    return cur.convert("RGB")


def ensure_music(name):
    """Music isn't committed: fetch it from the URL in music/tracks.json on first use."""
    tracks = json.load(open(os.path.join(ENGINE, "music", "tracks.json")))
    track = tracks[name]
    path = os.path.join(ENGINE, "music", track["file"])
    if not os.path.exists(path):
        urllib.request.urlretrieve(track["url"], path)
    return path, track


def ensure_stock(spec):
    """Stock clips (social/engine/stock/<id>.mp4) aren't committed: fetch missing ones."""
    for scene in spec["scenes"]:
        for el in scene.get("layers", []):
            src = el.get("src", "")
            path = os.path.join(ROOT, src)
            if src.startswith("social/engine/stock/") and not os.path.exists(path):
                cid = os.path.splitext(os.path.basename(src))[0]
                for res in ("1080", "720"):
                    try:
                        urllib.request.urlretrieve(
                            f"https://assets.mixkit.co/videos/{cid}/{cid}-{res}.mp4", path)
                        break
                    except OSError:
                        continue


def run(cmd):
    subprocess.run(cmd, check=True)


def main(spec_path):
    spec = json.load(open(spec_path))
    rid = spec["id"]
    out = os.path.join(ROOT, "social", "out", rid)
    os.makedirs(out, exist_ok=True)
    ensure_stock(spec)
    starts, total, xf = timeline(spec)
    n = round(total * FPS)

    silent = os.path.join(out, f"{rid}-video.mp4")
    enc = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
         "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "slow",
         "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", silent],
        stdin=subprocess.PIPE)
    cover_t = spec.get("cover_t", total / 2)
    for k in range(n):
        t = k / FPS
        frame = frame_at(spec, starts, xf, t)
        if abs(t - cover_t) < 0.5 / FPS:
            frame.save(os.path.join(out, f"{rid}-cover.jpg"), quality=92)
        enc.stdin.write(frame.tobytes())
        if k % 60 == 0:
            print(f"  {rid}: frame {k}/{n}", flush=True)
    enc.stdin.close()
    if enc.wait():
        sys.exit("ffmpeg encode failed")
    for clip in _clips.values():
        clip.proc.kill()

    # silent twin: a real (silent) audio track keeps every uploader happy
    run(["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-f", "lavfi", "-i",
         "anullsrc=r=48000:cl=stereo", "-shortest", "-c:v", "copy", "-c:a", "aac",
         "-b:a", "128k", "-movflags", "+faststart", os.path.join(out, f"{rid}-no-music.mp4")])

    music = spec.get("music")
    if music:
        path, track = ensure_music(music["track"])
        start = music.get("start", 0)
        fo = max(0, total - 1.2)
        af = (f"atrim=start={start}:duration={total},asetpts=PTS-STARTPTS,"
              f"afade=t=in:d=0.4,afade=t=out:st={fo}:d=1.2,"
              f"loudnorm=I=-14:TP=-1.5:LRA=11")
        run(["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", path,
             "-filter_complex", f"[1:a]{af}[a]", "-map", "0:v", "-map", "[a]",
             "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
             "-movflags", "+faststart", "-shortest", os.path.join(out, f"{rid}.mp4")])
    os.remove(silent)

    run(["ffmpeg", "-y", "-loglevel", "error", "-i", os.path.join(out, f"{rid}-no-music.mp4"),
         "-vf", "fps=2,scale=216:-1,drawtext=text='%{pts\\:hms}':x=4:y=4:fontsize=18:"
         "fontcolor=yellow:box=1:boxcolor=black,tile=8x3", "-frames:v", "1",
         os.path.join(out, f"{rid}-sheet.jpg")])
    print(f"done: {out}  ({total:.1f}s, {n} frames)")


if __name__ == "__main__":
    for p in sys.argv[1:]:
        main(p)
