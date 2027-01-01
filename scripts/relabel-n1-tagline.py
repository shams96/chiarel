#!/usr/bin/env python3
"""Re-letter the N1 (Clarity Neck & Décolleté Crème) tagline so it sits inside the bottle face.

The old artwork set "For crepey-looking / skin on the neck / and chest" at ~80% of the bottle width, with the
last line on the lighter base band. This sets the same words, same line breaks, smaller, centred and raised
clear of the band, in the site font (Libre Bodoni). Nothing else on the label changes.

  python scripts/relabel-n1-tagline.py                 packshot + honeycomb still + ambient video
  python scripts/relabel-n1-tagline.py --only bottle   or: honeycomb | video | scene | festive | studio | og | waterfall
  python scripts/relabel-n1-tagline.py --ref <ref>     read the old artwork from this git ref (default: the commit before the first fix)

Outputs are NEW filenames (-v2): /assets is served with a one-year Cache-Control, so a same-name
overwrite would not reach returning visitors. Repoint the site to them and delete the old files.

How it works
  1. Packshot (clean artwork): erase the old tagline by inpainting, draw the new one.
  2. Scene stills and video: the bottle there is the same packshot, scaled and lit. The packshot is warped onto
     the scene (registration constants below, fitted on the tagline), colour-matched to the scene with a
     two-point map (glass -> scene glass, cream text -> scene cream) plus a low-frequency lighting residual, and
     only the tagline rows of the bottle face are replaced. Everything outside is untouched.
  3. The mirrored reflection under the bottle gets the same change (attenuated and blurred as measured).
  4. Video: the camera is locked, so the same patch is applied to every frame (lighting residual per frame).

Needs: pip install numpy pillow scipy scikit-image fonttools brotli   and ffmpeg on PATH (video only).
"""
import argparse
import io
import os
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage as ndi
from skimage.restoration import inpaint_biharmonic
from fontTools.ttLib import TTFont

ROOT = subprocess.check_output(["git", "rev-parse", "--show-toplevel"], text=True).strip()
P = "public/assets/products/"
OLD = dict(
    bottle=P + "clarity-neck-decollete-creme-bottle.png",
    honeycomb=P + "clarity-neck-decollete-creme-honeycomb.jpg",
    video=P + "n1-neck-decollete-ambient.mp4",
)
NEW = dict(
    bottle=P + "clarity-neck-decollete-creme-bottle-v2.png",
    honeycomb=P + "clarity-neck-decollete-creme-honeycomb-v2.jpg",
    video=P + "n1-neck-decollete-ambient-v2.mp4",
)
# Other N1 stills: same artwork, later fix. old -> new (new names: /assets is cached for a year).
STILLS = {
    "scene": (P + "clarity-neck-decollete-creme-scene-v2.jpg", P + "clarity-neck-decollete-creme-scene-v3.jpg"),
    "festive": (P + "clarity-neck-decollete-creme-festive-scene-v2.jpg", P + "clarity-neck-decollete-creme-festive-scene-v3.jpg"),
    "studio": (P + "clarity-neck-decollete-creme-studio.jpg", P + "clarity-neck-decollete-creme-studio-v2.jpg"),
    "og": (P + "clarity-neck-decollete-creme-og.jpg", P + "clarity-neck-decollete-creme-og-v2.jpg"),
    "waterfall": (P + "clarity-neck-decollete-creme-waterfall.jpg", P + "clarity-neck-decollete-creme-waterfall-v2.jpg"),
}
# The commit just before the first tagline fix (PR #198): the old packshot, honeycomb and video live there.
DEFAULT_REF = "d97f316^"

LINES = ["For crepey-looking", "skin on the neck", "and chest"]

# Packshot layout (1400x1400): bottle face x 522..855, old tagline box, bottom of the product name, label centre.
PACK = dict(face=(522, 855), tag_box=(545, 960, 835, 1100), name_bottom=934, cx=692)
STYLE = dict(k=0.86, pitch_fac=0.74, gap_fac=0.47, track_em=0.04, wght=560, blur=0.35)

# Registration of the packshot onto each scene (scene = s * pack + t), fitted on the tagline, plus the reflection
# (mirror: y' = SUM - y, blur sigma, per-channel attenuation) and the rows of the bottle face to replace.
HONEYCOMB = dict(geom=(0.88769364, -62.0398502, 347.34317795), sigma=0.6, rows=(1188, 1345), erode=3, low=7,
                 mirror=(2716, 3.0, (0.468, 0.448, 0.403)))
VIDEO = dict(geom=(0.58806119, -38.94017856, 229.28307761), sigma=0.8, rows=(786, 893), erode=2, low=5,
             mirror=(1798, 2.0, (0.407, 0.442, 0.390)))
# The other stills are copies of the same packshot. Rows of the bottle face to replace = packshot rows 947..1124
# mapped through the geometry. No reflection carry-over: their reflection is faint and blurred (correlation with the
# tagline rows <= 0.65, gain about 0.1), so the old text leaves no visible trace there.
PACK_ROWS = (947, 1124)
SCENE = dict(geom=(0.79968997, 111.51213211, 579.48965165), sigma=0.15, erode=2, low=5, mirror=None)
FESTIVE = dict(geom=(0.62251186, 410.58230353, 770.78632844), sigma=0.37, erode=2, low=5, mirror=None)
STUDIO = dict(geom=(0.63601975, 261.56300800, 797.43472352), sigma=0.42, erode=2, low=5, mirror=None)
OG = dict(geom=(0.40944779, 316.88395054, 5.70857532), sigma=0.12, erode=1, low=4, mirror=None)
PATCH_CFG = dict(scene=SCENE, festive=FESTIVE, studio=STUDIO, og=OG)
# The waterfall image is a different render (own lettering, a lighter inner panel), so it is re-lettered in place.
WATERFALL = dict(face=(355, 728), erase_box=(385, 1385, 700, 1575), name_bottom=1355, cx=543, k=0.85, gap_fac=0.6, pitch_fac=0.75)


def git_bytes(ref, path):
    return subprocess.check_output(["git", "show", f"{ref}:{path}"], cwd=ROOT)


def load_old(path, ref):
    full = os.path.join(ROOT, path)
    if os.path.exists(full):
        return open(full, "rb").read()
    return git_bytes(ref, path)


# ---------------------------------------------------------------- text
_ttf = None


def ttf_path():
    global _ttf
    if _ttf is None:
        _ttf = os.path.join(tempfile.gettempdir(), "libre-bodoni-latin.ttf")
        f = TTFont(os.path.join(ROOT, "public/fonts/libre-bodoni-latin.woff2"))
        f.flavor = None
        f.save(_ttf)
    return _ttf


def font_at(px, wght):
    ft = ImageFont.truetype(ttf_path(), px)
    try:
        ft.set_variation_by_axes([wght])
    except Exception:
        pass
    return ft


def text_width(ft, s, track):
    return sum(ft.getlength(c) for c in s) + track * (len(s) - 1)


def fit_px(target_w, s, track_em, wght):
    lo, hi = 6.0, 200.0
    for _ in range(40):
        mid = (lo + hi) / 2
        w = text_width(font_at(mid, wght), s, track_em * mid)
        lo, hi = (mid, hi) if w < target_w else (lo, mid)
    return (lo + hi) / 2


def text_layer(s, px, track_em, wght, ss=4):
    ft = font_at(px * ss, wght)
    w = text_width(ft, s, track_em * px * ss)
    layer = Image.new("L", (int(w) + 8 * ss, int(px * ss * 1.6)), 0)
    d = ImageDraw.Draw(layer)
    x = 4 * ss
    for c in s:
        d.text((x, 0), c, font=ft, fill=255)
        x += ft.getlength(c) + track_em * px * ss
    asc = ft.getbbox("l")[1] / ss
    return layer.resize((layer.width // ss, layer.height // ss), Image.LANCZOS), asc


def relabel_packshot(img):
    """img: RGBA packshot. Returns the re-lettered RGBA packshot."""
    a = np.array(img).astype(np.float64)
    x0, y0, x1, y1 = PACK["tag_box"]
    crop = a[y0:y1, x0:x1, :3]
    hard = (crop[..., 0] > 120) & (crop[..., 1] > 110)
    rows = np.where(hard.sum(1) > 0)[0]
    groups, s, p = [], rows[0], rows[0]
    for r in rows[1:]:
        if r - p > 3:
            groups.append((s + y0, p + y0)); s = r
        p = r
    groups.append((s + y0, p + y0))
    cols1 = np.where(hard[groups[0][0] - y0: groups[0][1] - y0 + 1].sum(0) > 0)[0]
    old_w = max(1, int(np.ptp(cols1)) + 1)
    pitch_old = (groups[-1][0] - groups[0][0]) / max(1, len(groups) - 1)
    text_rgb = tuple(int(round(v)) for v in np.median(crop[(crop[..., 0] > 150) & (crop[..., 1] > 140)], axis=0))

    mask = ndi.binary_dilation(hard, iterations=3)
    inp = inpaint_biharmonic(crop / 255.0, mask, channel_axis=-1)
    a[y0:y1, x0:x1, :3] = np.clip(inp * 255.0, 0, 255)
    out = Image.fromarray(a.astype(np.uint8), "RGBA")

    px = fit_px(old_w * STYLE["k"], LINES[0], STYLE["track_em"], STYLE["wght"])
    pitch = pitch_old * STYLE["pitch_fac"]
    top1 = PACK["name_bottom"] + pitch_old * STYLE["gap_fac"]
    solid = Image.new("RGBA", (1, 1), text_rgb + (255,))
    for i, line in enumerate(LINES):
        layer, asc = text_layer(line, px, STYLE["track_em"], STYLE["wght"])
        layer = layer.filter(ImageFilter.GaussianBlur(STYLE["blur"]))
        lx = int(round(PACK["cx"] - layer.width / 2)); ly = int(round(top1 + i * pitch - asc))
        out.paste(solid.resize(layer.size), (lx, ly), layer)
    return out


# ---------------------------------------------------------------- scene transfer
def warp(src, s, tx, ty, shape, order=1):
    """scene(x, y) = src((x - tx) / s, (y - ty) / s)"""
    H, W = shape
    inv = 1.0 / s
    if src.ndim == 2:
        return ndi.affine_transform(src, [inv, inv], offset=[-ty * inv, -tx * inv], output_shape=(H, W), order=order, mode="nearest")
    return np.stack([warp(src[..., c], s, tx, ty, shape, order) for c in range(src.shape[2])], axis=-1)


class FacePatch:
    """Replaces the tagline rows of the bottle face in a scene with the new packshot, colour-matched."""

    def __init__(self, cfg, pack_old_rgba, pack_new_rgba, ref_scene, cream=(150, 140), thr=18):
        self.cfg = cfg
        s, tx, ty = cfg["geom"]
        H, W, _ = ref_scene.shape
        self.shape = (H, W)
        po = np.array(pack_old_rgba.convert("RGB")).astype(float)
        pn = np.array(pack_new_rgba.convert("RGB")).astype(float)
        pa = np.array(pack_old_rgba)[..., 3] / 255.0
        sg = cfg["sigma"]
        wo = ndi.gaussian_filter(warp(po, s, tx, ty, (H, W)), (sg, sg, 0))
        wn = ndi.gaussian_filter(warp(pn, s, tx, ty, (H, W)), (sg, sg, 0))
        wa = warp(pa, s, tx, ty, (H, W))
        ya, yb = cfg.get("rows") or (int(round(ty + PACK_ROWS[0] * s)), int(round(ty + PACK_ROWS[1] * s)))
        band = np.zeros((H, W), bool); band[ya:yb, :] = True
        face = ndi.binary_erosion((wa > 0.98) & band, iterations=cfg["erode"])
        chg = np.abs(wo - wn).max(-1) > thr
        scene_text = (ref_scene[..., 0] > cream[0]) & (ref_scene[..., 1] > cream[1]) & face
        pack_text = (wo[..., 0] > cream[0]) & (wo[..., 1] > cream[1]) & face
        clean = face & ~ndi.binary_dilation(chg | scene_text, iterations=3)
        self.g = []; self.b = []
        for c in range(3):
            bg_p, bg_s = np.median(wo[..., c][clean]), np.median(ref_scene[..., c][clean])
            tx_p, tx_s = np.median(wo[..., c][pack_text]), np.median(ref_scene[..., c][scene_text])
            g = (tx_s - bg_s) / (tx_p - bg_p)
            self.g.append(g); self.b.append(bg_s - g * bg_p)
        self.wo, self.wn, self.clean = wo, wn, clean
        a = ndi.gaussian_filter(face.astype(float), 1.2)
        ramp = np.clip(np.minimum((np.arange(H)[:, None] - ya) / 6.0, (yb - np.arange(H)[:, None]) / 6.0), 0, 1)
        self.alpha = (a * ramp)[..., None]
        ys, xs = np.where(self.alpha[..., 0] > 0)
        self.box = (max(ys.min() - 12, 0), min(ys.max() + 13, H), max(xs.min() - 12, 0), min(xs.max() + 13, W))
        y0, y1, x0, x1 = self.box
        self.cwo, self.cwn, self.cclean, self.calpha = wo[y0:y1, x0:x1], wn[y0:y1, x0:x1], clean[y0:y1, x0:x1], self.alpha[y0:y1, x0:x1]

    def apply(self, scene):
        """scene: HxWx3 uint8/float. Returns uint8 with the bottle face and its reflection updated."""
        y0, y1, x0, x1 = self.box
        sc = np.asarray(scene, dtype=np.float64)
        crop = sc[y0:y1, x0:x1]
        patch = np.zeros_like(crop)
        w = self.cclean.astype(float)
        den = np.maximum(ndi.gaussian_filter(w, self.cfg["low"]), 1e-3)
        for c in range(3):
            resid = np.where(self.cclean, crop[..., c] - (self.g[c] * self.cwo[..., c] + self.b[c]), 0.0)
            low = ndi.gaussian_filter(resid, self.cfg["low"]) / den
            patch[..., c] = self.g[c] * self.cwn[..., c] + self.b[c] + low
        new = sc.copy()
        new[y0:y1, x0:x1] = crop * (1 - self.calpha) + patch * self.calpha
        new = np.clip(new, 0, 255)
        return self._reflect(sc, new) if self.cfg.get("mirror") else np.clip(new, 0, 255).astype(np.uint8)

    def _reflect(self, old, new):
        msum, sig, alpha = self.cfg["mirror"]
        ya, yb = self.cfg["rows"]
        diff = new[ya:yb] - old[ya:yb]
        diff = ndi.gaussian_filter(diff, (sig, sig, 0))[::-1]
        ry0, ry1 = msum - (yb - 1), msum - ya
        out = new.copy()
        for c in range(3):
            out[ry0:ry1 + 1, :, c] = old[ry0:ry1 + 1, :, c] + alpha[c] * diff[:, :, c]
        return np.clip(out, 0, 255).astype(np.uint8)


# ---------------------------------------------------------------- outputs
def make_honeycomb(ref, old_pack, new_pack):
    src = Image.open(io.BytesIO(load_old(OLD["honeycomb"], ref))).convert("RGB")
    scene = np.array(src).astype(float)
    res = FacePatch(HONEYCOMB, old_pack, new_pack, scene).apply(scene)
    out = os.path.join(ROOT, NEW["honeycomb"])
    Image.fromarray(res).save(out, quality=93, optimize=True, progressive=True, subsampling=0)
    print("wrote", NEW["honeycomb"], os.path.getsize(out) // 1024, "KB")


def make_still(key, ref, old_pack, new_pack):
    src_path, out_path = STILLS[key]
    src = Image.open(io.BytesIO(load_old(src_path, ref))).convert("RGB")
    scene = np.array(src).astype(float)
    if key == "waterfall":
        res = relabel_waterfall(scene)
    else:
        res = FacePatch(PATCH_CFG[key], old_pack, new_pack, scene).apply(scene)
    out = os.path.join(ROOT, out_path)
    Image.fromarray(res).save(out, quality=93, optimize=True, progressive=True, subsampling=0)
    print("wrote", out_path, os.path.getsize(out) // 1024, "KB")


def relabel_waterfall(scene):
    """Erase the old tagline (strokes and their dark halo, filled by inpainting) and set the new one."""
    c = WATERFALL
    x0, y0, x1, y1 = c["erase_box"]
    pad = 12
    reg = scene[y0 - pad:y1 + pad, x0 - pad:x1 + pad]
    txt = (reg[..., 0] > 75) & (reg[..., 1] > 75) & (reg[..., 0] > reg[..., 2] + 10)
    bg = np.stack([ndi.median_filter(reg[..., k], size=21) for k in range(3)], -1)
    near = ndi.binary_dilation(txt, iterations=7)
    m = ndi.binary_dilation(((np.abs(reg - bg).max(-1) > 9) & near) | txt, iterations=2)
    inb = np.zeros_like(m); inb[pad:-pad, pad:-pad] = True
    m &= inb
    out = scene.copy()
    out[y0 - pad:y1 + pad, x0 - pad:x1 + pad] = np.clip(inpaint_biharmonic(reg / 255.0, m, channel_axis=-1) * 255.0, 0, 255)
    # old line geometry and text colour, measured on the untouched pixels
    tb = scene[y0:y1, x0:x1]
    hard = (tb[..., 0] > 120) & (tb[..., 1] > 110)
    rows = np.where(hard.sum(1) > 0)[0]
    groups, st, pv = [], rows[0], rows[0]
    for r in rows[1:]:
        if r - pv > 3:
            groups.append((st + y0, pv + y0)); st = r
        pv = r
    groups.append((st + y0, pv + y0))
    cols1 = np.where(hard[groups[0][0] - y0: groups[0][1] - y0 + 1].sum(0) > 0)[0]
    old_w = int(np.ptp(cols1)) + 1
    pitch_old = (groups[-1][0] - groups[0][0]) / max(1, len(groups) - 1)
    text_rgb = tuple(int(round(v)) for v in np.median(tb[(tb[..., 0] > 150) & (tb[..., 1] > 140)], axis=0))
    img = Image.fromarray(out.astype(np.uint8), "RGB").convert("RGBA")
    px = fit_px(old_w * c["k"], LINES[0], STYLE["track_em"], STYLE["wght"])
    top1 = c["name_bottom"] + pitch_old * c["gap_fac"]
    solid = Image.new("RGBA", (1, 1), text_rgb + (255,))
    for i, line in enumerate(LINES):
        layer, asc = text_layer(line, px, STYLE["track_em"], STYLE["wght"])
        layer = layer.filter(ImageFilter.GaussianBlur(STYLE["blur"]))
        lx = int(round(c["cx"] - layer.width / 2)); ly = int(round(top1 + i * pitch_old * c["pitch_fac"] - asc))
        img.paste(solid.resize(layer.size), (lx, ly), layer)
    return np.array(img.convert("RGB"))


def make_video(ref, old_pack, new_pack):
    data = load_old(OLD["video"], ref)
    tmp_in = os.path.join(tempfile.gettempdir(), "n1-ambient-old.mp4")
    open(tmp_in, "wb").write(data)
    probe = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                     "stream=width,height,r_frame_rate", "-of", "csv=p=0", tmp_in], text=True).strip().split(",")
    W, H = int(probe[0]), int(probe[1])
    num, den = probe[2].split("/")
    fps = float(num) / float(den)
    # reference frame for the colour map: 2 s in
    png = subprocess.check_output(["ffmpeg", "-v", "error", "-ss", "2", "-i", tmp_in, "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"])
    ref_scene = np.array(Image.open(io.BytesIO(png)).convert("RGB")).astype(float)
    patch = FacePatch(VIDEO, old_pack, new_pack, ref_scene)
    out = os.path.join(ROOT, NEW["video"])
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", tmp_in, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(fps), "-i", "-",
                            "-c:v", "libx264", "-crf", "24", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", out],
                           stdin=subprocess.PIPE)
    n = 0
    fsz = W * H * 3
    while True:
        buf = dec.stdout.read(fsz)
        if len(buf) < fsz:
            break
        frame = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
        enc.stdin.write(patch.apply(frame).tobytes())
        n += 1
    enc.stdin.close(); enc.wait(); dec.wait()
    os.remove(tmp_in)
    print("wrote", NEW["video"], f"{n} frames", os.path.getsize(out) // 1024, "KB")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=["bottle", "honeycomb", "video"] + list(STILLS))
    ap.add_argument("--ref", default=DEFAULT_REF)
    a = ap.parse_args()
    old_pack = Image.open(io.BytesIO(load_old(OLD["bottle"], a.ref))).convert("RGBA")
    new_pack = relabel_packshot(old_pack)
    if a.only in (None, "bottle"):
        out = os.path.join(ROOT, NEW["bottle"]); new_pack.save(out, optimize=True)
        print("wrote", NEW["bottle"], os.path.getsize(out) // 1024, "KB")
    if a.only in (None, "honeycomb"):
        make_honeycomb(a.ref, old_pack, new_pack)
    if a.only in (None, "video"):
        make_video(a.ref, old_pack, new_pack)
    for key in STILLS:
        if a.only in (None, key):
            make_still(key, a.ref, old_pack, new_pack)


if __name__ == "__main__":
    sys.exit(main())
