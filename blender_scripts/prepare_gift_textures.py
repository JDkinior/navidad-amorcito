"""
Generate high-craft reference textures for the upgraded 3D gift models:
  - cow_socks_tex.png (1024x1024): fluffy cream fleece + knit cuff ribs + cute embroidered cow faces + black spots
  - cow_socks_bump.png (512x512): soft multi-scale fuzzy fleece heightmap
  - chick_plush_tex.png (512x512): warm golden-yellow plush micro-tuft fleece
  - chick_plush_bump.png (512x512): soft fuzzy plush heightmap
Saves into blender_scripts/textures/ (outside public/ to keep deploys compact).
"""

import os
import math
import random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PROJECT_DIR = r"c:\Users\degkp\Documents\Proyectos\REgalo de navidad"
TEX_DIR = os.path.join(PROJECT_DIR, "blender_scripts", "textures")
os.makedirs(TEX_DIR, exist_ok=True)


def make_fuzzy_noise(w, h, seed=42):
    rng = np.random.default_rng(seed)
    coarse = Image.fromarray((rng.uniform(0, 255, (h // 8, w // 8))).astype(np.uint8)).resize((w, h), Image.BICUBIC)
    mid = Image.fromarray((rng.uniform(0, 255, (h // 3, w // 3))).astype(np.uint8)).resize((w, h), Image.BICUBIC)
    fine = Image.fromarray((rng.uniform(0, 255, (h, w))).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius=0.8))
    arr = 0.45 * np.asarray(coarse, dtype=np.float32) + 0.35 * np.asarray(mid, dtype=np.float32) + 0.20 * np.asarray(fine, dtype=np.float32)
    arr = np.clip(arr, 0, 255).astype(np.uint8)
    return arr


def draw_cow_face(draw, cx, cy, scale=1.0, tilt_deg=0.0):
    """Draws an adorable embroidered cartoon cow head matching public/gifts/gift-socks.jpg."""
    # Helper to rotate/translate local points around (cx, cy)
    rad = math.radians(tilt_deg)
    ca, sa = math.cos(rad), math.sin(rad)

    def tf(pts):
        out = []
        for x, y in pts:
            xs, ys = x * scale, y * scale
            out.append((cx + xs * ca - ys * sa, cy + xs * sa + ys * ca))
        return out

    ink = (26, 24, 28)
    cream = (248, 245, 238)
    pink = (234, 162, 178)
    lw = max(3, int(6 * scale))

    # Horns (tiny cream nubs outlined in black)
    for sgn in (-1, 1):
        horn = tf([(sgn * 26, -34), (sgn * 34, -56), (sgn * 14, -44)])
        draw.polygon(horn, fill=cream, outline=ink)
        draw.line(horn + [horn[0]], fill=ink, width=max(2, lw - 1))

    # Ears (stubby outward ears; right ear solid black patch like the reference photo!)
    left_ear = tf([(-42, -16), (-74, -26), (-78, -8), (-46, 4)])
    draw.polygon(left_ear, fill=cream)
    draw.line(left_ear + [left_ear[0]], fill=ink, width=lw, joint="curve")

    right_ear = tf([(40, -18), (74, -30), (80, -10), (48, 6)])
    draw.polygon(right_ear, fill=ink)

    # Head outline (slightly wider rounded oval-square)
    head_pts = []
    for i in range(28):
        a = (i / 28.0) * math.tau
        px = math.cos(a) * 52
        py = math.sin(a) * 44
        if py > 10:
            px *= 1.06
        head_pts.append((px, py))
    head_tf = tf(head_pts)
    draw.polygon(head_tf, fill=cream)
    draw.line(head_tf + [head_tf[0]], fill=ink, width=lw, joint="curve")

    # Black forehead patch on the right side (matching the real socks!)
    patch_pts = tf([
        (12, -43), (32, -39), (48, -22), (50, -2),
        (36, -6), (26, -18), (18, -32),
    ])
    draw.polygon(patch_pts, fill=ink)

    # Happy curved eyes (^ ^)
    for ex in (-18, 18):
        eye_arc = tf([
            (ex - 9, -6), (ex - 4, -14), (ex + 4, -14), (ex + 9, -6)
        ])
        draw.line(eye_arc, fill=ink, width=max(2, int(5 * scale)), joint="curve")

    # Soft pastel-pink oval snout outlined in black
    snout_pts = []
    for i in range(24):
        a = (i / 24.0) * math.tau
        snout_pts.append((math.cos(a) * 38, 22 + math.sin(a) * 20))
    snout_tf = tf(snout_pts)
    draw.polygon(snout_tf, fill=pink)
    draw.line(snout_tf + [snout_tf[0]], fill=ink, width=max(2, lw - 1), joint="curve")

    # Tiny nostrils inside snout
    for nx in (-12, 12):
        nostril_pts = []
        for i in range(12):
            a = (i / 12.0) * math.tau
            nostril_pts.append((nx + math.cos(a) * 3.8, 21 + math.sin(a) * 5.2))
        draw.polygon(tf(nostril_pts), fill=ink)


def draw_cow_spot(draw, cx, cy, r, rng):
    ink = (26, 24, 28)
    pts = []
    n = 10
    for i in range(n):
        a = (i / n) * math.tau
        rr = r * rng.uniform(0.65, 1.25)
        pts.append((cx + math.cos(a) * rr * 1.15, cy + math.sin(a) * rr * 0.85))
    draw.polygon(pts, fill=ink)


def generate_cow_socks_textures():
    w, h = 1024, 1024
    noise = make_fuzzy_noise(w, h, seed=101).astype(np.float32) / 255.0
    # Warm creamy white fleece base (#F6F4EC)
    base = np.zeros((h, w, 3), dtype=np.float32)
    base[:, :, 0] = 244 + (noise - 0.5) * 18
    base[:, :, 1] = 241 + (noise - 0.5) * 18
    base[:, :, 2] = 232 + (noise - 0.5) * 18

    # Top ribbed cuff band (top 140px = v > 0.86)
    xs = np.arange(w, dtype=np.float32)
    rib = (np.sin(xs * (math.tau / 16.0)) * 0.5 + 0.5)
    for y in range(150):
        fade = 1.0 - max(0.0, (y - 105) / 45.0)
        shade = 1.0 - (1.0 - rib) * 0.08 * fade
        base[y, :, :] *= shade[:, None]

    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))
    draw = ImageDraw.Draw(img)

    # Tiled embroidered cow faces across 4 rows x 3 columns (avoiding cuff band at top & toe seam at bottom)
    rng = random.Random(2026)
    rows = [
        (250, [170, 512, 854], 0.96),
        (465, [340, 682, 1024], 0.96),
        (680, [170, 512, 854], 0.96),
        (875, [340, 682, 1024], 0.86),
    ]
    for cy, cols, sc in rows:
        for cx in cols:
            tilt = rng.uniform(-12.0, 12.0)
            draw_cow_face(draw, cx, cy, scale=sc, tilt_deg=tilt)
            if cx == 1024:
                # Wrap cleanly across U seam
                draw_cow_face(draw, 0, cy, scale=sc, tilt_deg=tilt)

    # Scatter irregular fluffy black cow spots between the faces
    spot_coords = [
        (340, 235, 18), (685, 245, 20), (45, 265, 16), (995, 265, 16),
        (170, 445, 21), (512, 480, 18), (855, 440, 19),
        (340, 665, 19), (685, 690, 22), (48, 660, 17), (998, 660, 17),
        (175, 865, 18), (515, 895, 17), (855, 855, 19),
    ]
    for sx, sy, sr in spot_coords:
        draw_cow_spot(draw, sx, sy, sr, rng)

    # Subtle knitting softness blur so the print looks knitted into fleece (not crisp vector)
    img = img.filter(ImageFilter.GaussianBlur(radius=0.9))
    img.save(os.path.join(TEX_DIR, "cow_socks_tex.png"))

    # Fuzzy fleece bump map (512x512)
    bump = make_fuzzy_noise(512, 512, seed=202)
    Image.fromarray(bump).save(os.path.join(TEX_DIR, "cow_socks_bump.png"))
    print("[OK] Saved cow_socks_tex.png & cow_socks_bump.png")


def generate_chick_plush_textures():
    w, h = 512, 512
    n1 = make_fuzzy_noise(w, h, seed=303).astype(np.float32) / 255.0
    n2 = make_fuzzy_noise(w, h, seed=404).astype(np.float32) / 255.0
    # Warm golden butter-yellow plush matching gift-chick.jpg
    rgb = np.zeros((h, w, 3), dtype=np.float32)
    rgb[:, :, 0] = 248 + (n1 - 0.5) * 20
    rgb[:, :, 1] = 212 + (n1 - 0.5) * 26 + (n2 - 0.5) * 10
    rgb[:, :, 2] = 88 + (n1 - 0.5) * 28
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(os.path.join(TEX_DIR, "chick_plush_tex.png"))

    # Soft directional plush bump
    bump = np.clip(n1 * 0.55 + n2 * 0.45, 0, 1) * 255.0
    Image.fromarray(bump.astype(np.uint8)).save(os.path.join(TEX_DIR, "chick_plush_bump.png"))
    print("[OK] Saved chick_plush_tex.png & chick_plush_bump.png")


if __name__ == "__main__":
    generate_cow_socks_textures()
    generate_chick_plush_textures()
