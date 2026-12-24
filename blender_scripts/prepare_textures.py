"""
Prepares real Temu gift images (AVIF -> optimized JPG) and generates
high-resolution organic RGBA pine bough, snow, and cow-sock textures.
"""

import os
import math
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

PROJECT_DIR = Path(r"c:\Users\degkp\Documents\Proyectos\REgalo de navidad")
UPLOAD_DIR = Path(r"C:\Users\degkp\.gemini\antigravity\brain\f4674496-c0dc-4919-a3bf-113a4b4eecf6\.user_uploaded")
GIFTS_OUT = PROJECT_DIR / "public" / "gifts"
TEX_OUT = PROJECT_DIR / "blender_scripts" / "textures"
GIFTS_OUT.mkdir(parents=True, exist_ok=True)
TEX_OUT.mkdir(parents=True, exist_ok=True)

random.seed(1224)


def convert_gift_images():
    mapping = [
        ("media_1798147334209_54a4de49.avif", "gift-earbuds.jpg"),
        ("media_1798147334209_6ecdfdd4.avif", "gift-chick.jpg"),
        ("media_1798147334209_82104b38.avif", "gift-socks.jpg"),
        ("media_1798147334209_997a8715.avif", "gift-razors.jpg"),
        ("media_1798147334210_0146be80.avif", "gift-cream-body.jpg"),
        ("media_1798147334210_4f3b4c0b.avif", "gift-wine-body.jpg"),
    ]
    for src_name, dst_name in mapping:
        src = UPLOAD_DIR / src_name
        dst = GIFTS_OUT / dst_name
        im = Image.open(src).convert("RGB")
        im.thumbnail((900, 900), Image.Resampling.LANCZOS)
        im.save(dst, "JPEG", quality=88, optimize=True)
        print(f"[IMG] {dst_name} -> {im.size} ({dst.stat().st_size // 1024} KB)")


def draw_needle_spray(draw, origin_x, origin_y, angle, length, count, color_base, color_tip, frost_prob=0.0):
    ca, sa = math.cos(angle), math.sin(angle)
    px, py = -sa, ca  # perpendicular
    # Thin woody twig
    end_x = origin_x + ca * length
    end_y = origin_y + sa * length
    draw.line([(origin_x, origin_y), (end_x, end_y)], fill=(72, 46, 30, 255), width=max(2, int(length * 0.025)))

    for i in range(count):
        t = i / max(1, count - 1)
        bx = origin_x + ca * (length * (0.04 + t * 0.94))
        by = origin_y + sa * (length * (0.04 + t * 0.94))
        n_len = length * (0.20 + 0.14 * math.sin(t * math.pi)) * random.uniform(0.75, 1.2)
        for sgn in (-1, 1):
            spread = random.uniform(0.42, 0.95) * (1.0 - t * 0.35)
            na = angle + sgn * spread
            nx = bx + math.cos(na) * n_len
            ny = by + math.sin(na) * n_len
            mx = bx + math.cos(na) * n_len * 0.52
            my = by + math.sin(na) * n_len * 0.52
            w = max(2, int(length * 0.017))
            # Outer shaded needle
            c = (
                int(color_base[0] + (color_tip[0] - color_base[0]) * t + random.randint(-8, 10)),
                int(color_base[1] + (color_tip[1] - color_base[1]) * t + random.randint(-10, 12)),
                int(color_base[2] + (color_tip[2] - color_base[2]) * t + random.randint(-6, 8)),
                255,
            )
            c = tuple(max(0, min(255, v)) for v in c)
            draw.polygon([(bx, by), (mx + px * w * 0.45, my + py * w * 0.45), (nx, ny), (mx - px * w * 0.45, my - py * w * 0.45)], fill=c)
            # Subtle frost tip on outer needles
            if frost_prob > 0 and t > 0.55 and random.random() < frost_prob:
                fx = bx + math.cos(na) * n_len * 0.62
                fy = by + math.sin(na) * n_len * 0.62
                draw.line([(fx, fy), (nx, ny)], fill=(225, 236, 248, 235), width=max(2, int(w * 0.9)))


def generate_pine_bough(filename, with_snow=False, seed=100, snow_amount=1.0, hue_shift=(0, 0, 0)):
    random.seed(seed)
    size = 1024
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)

    cx = size * 0.5
    base_y = size * 0.96
    main_len = size * random.uniform(0.84, 0.91)

    # Slight organic bend to central stem
    curve_x = random.uniform(-26, 26)
    stem_pts = []
    for k in range(12):
        t = k / 11.0
        sx = cx + math.sin(t * math.pi) * curve_x
        sy = base_y - t * main_len
        stem_pts.append((sx, sy))
    draw.line(stem_pts, fill=(64, 41, 25, 255), width=14)

    base_col = (
        max(0, min(255, 16 + hue_shift[0])),
        max(0, min(255, 56 + hue_shift[1])),
        max(0, min(255, 30 + hue_shift[2])),
    )
    tip_col = (
        max(0, min(255, (42 if not with_snow else 34) + hue_shift[0])),
        max(0, min(255, (108 if not with_snow else 86) + hue_shift[1])),
        max(0, min(255, (60 if not with_snow else 58) + hue_shift[2])),
    )

    def stem_x(t):
        return cx + math.sin(t * math.pi) * curve_x

    # Dense background darker needle layer
    n_sprays = random.randint(17, 22)
    for i in range(n_sprays):
        t = i / (n_sprays - 1)
        sx = stem_x(t * 0.92)
        sy = base_y - t * main_len * 0.92
        slen = size * (0.44 * (1.0 - t * 0.66) + 0.05) * random.uniform(0.88, 1.08)
        for sgn in (-1, 1):
            ang = -math.pi * 0.5 + sgn * (0.98 - t * 0.48 + random.uniform(-0.12, 0.12))
            draw_needle_spray(draw, sx, sy, ang, slen, random.randint(22, 28), (12, 42, 22), (26, 74, 40), frost_prob=0.10 if not with_snow else 0.22)

    # Lush mid spruce layer
    n_mid = random.randint(15, 20)
    for i in range(n_mid):
        t = i / (n_mid - 1)
        sx = stem_x(t * 0.95)
        sy = base_y - t * main_len * 0.95 - 8
        slen = size * (0.39 * (1.0 - t * 0.68) + 0.05) * random.uniform(0.90, 1.08)
        for sgn in (-1, 1):
            ang = -math.pi * 0.5 + sgn * (0.86 - t * 0.44 + random.uniform(-0.09, 0.09))
            draw_needle_spray(draw, sx, sy, ang, slen, random.randint(24, 30), base_col, tip_col, frost_prob=0.16 if not with_snow else 0.30)

    # Center spine fine needles
    draw_needle_spray(draw, cx, base_y - 12, -math.pi * 0.5, main_len * 0.98, 56, (20, 66, 34), (48, 118, 66), frost_prob=0.14 if not with_snow else 0.28)

    if with_snow:
        snow_layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        sd = ImageDraw.Draw(snow_layer)
        alpha = im.split()[3]
        count = int(115 * snow_amount)
        for _ in range(count):
            rx = random.randint(int(size * 0.14), int(size * 0.86))
            ry = random.randint(int(size * 0.06), int(size * 0.78))
            if alpha.getpixel((rx, ry)) > 175:
                rrx = random.randint(18, 52)
                rry = random.randint(10, 30)
                shade = random.randint(222, 246)
                sd.ellipse((rx - rrx, ry - rry, rx + rrx, ry + rry), fill=(shade, shade + 6, min(255, shade + 16), random.randint(135, 220)))
        snow_layer = snow_layer.filter(ImageFilter.GaussianBlur(radius=9))
        im = Image.alpha_composite(im, Image.composite(snow_layer, Image.new("RGBA", (size, size), (0, 0, 0, 0)), alpha))

    out = TEX_OUT / filename
    im.save(out, "PNG", optimize=True)
    print(f"[TEX] {filename} -> {im.size} ({out.stat().st_size // 1024} KB)")


def generate_cow_socks_texture():
    size = 512
    im = Image.new("RGB", (size, size), (246, 242, 234))
    draw = ImageDraw.Draw(im)

    # Soft fluffy fleece noise
    for _ in range(3600):
        x = random.randint(0, size - 1)
        y = random.randint(0, size - 1)
        v = random.randint(228, 252)
        draw.point((x, y), fill=(v, v - 3, v - 8))

    # Irregular black cow spots
    spots = [(80, 90, 22, 16), (390, 120, 26, 18), (240, 260, 20, 15), (90, 390, 24, 17), (430, 360, 22, 16), (290, 440, 18, 14), (160, 180, 16, 12)]
    for sx, sy, rx, ry in spots:
        draw.ellipse((sx - rx, sy - ry, sx + rx, sy + ry), fill=(34, 32, 34))

    # Cute smiling cow faces with pink snouts
    def draw_cow_face(cx, cy, s=1.0):
        # Ears
        draw.ellipse((cx - 42 * s, cy - 22 * s, cx - 20 * s, cy - 4 * s), fill=(250, 248, 244), outline=(35, 32, 35), width=max(2, int(3 * s)))
        draw.ellipse((cx + 20 * s, cy - 22 * s, cx + 42 * s, cy - 4 * s), fill=(250, 248, 244), outline=(35, 32, 35), width=max(2, int(3 * s)))
        # Head
        draw.ellipse((cx - 32 * s, cy - 28 * s, cx + 32 * s, cy + 28 * s), fill=(252, 250, 246), outline=(35, 32, 35), width=max(2, int(3 * s)))
        # Hair spot on top-right
        draw.ellipse((cx + 4 * s, cy - 26 * s, cx + 28 * s, cy - 6 * s), fill=(34, 32, 34))
        # Snout
        draw.ellipse((cx - 22 * s, cy + 2 * s, cx + 22 * s, cy + 24 * s), fill=(244, 182, 190), outline=(35, 32, 35), width=max(2, int(2.5 * s)))
        # Nostrils
        draw.ellipse((cx - 10 * s, cy + 10 * s, cx - 5 * s, cy + 15 * s), fill=(72, 48, 52))
        draw.ellipse((cx + 5 * s, cy + 10 * s, cx + 10 * s, cy + 15 * s), fill=(72, 48, 52))
        # Happy eyes
        draw.ellipse((cx - 14 * s, cy - 10 * s, cx - 8 * s, cy - 3 * s), fill=(30, 28, 30))
        draw.ellipse((cx + 8 * s, cy - 10 * s, cx + 14 * s, cy - 3 * s), fill=(30, 28, 30))

    for cx, cy, sc in [(140, 110, 0.95), (360, 220, 1.0), (150, 310, 0.95), (350, 400, 0.90), (260, 80, 0.78)]:
        draw_cow_face(cx, cy, sc)

    im = im.filter(ImageFilter.GaussianBlur(radius=0.5))
    out = TEX_OUT / "cow_socks_tex.png"
    im.save(out, "PNG", optimize=True)
    print(f"[TEX] cow_socks_tex.png -> {im.size}")


def generate_snow_bump():
    size = 512
    im = Image.new("L", (size, size), 128)
    draw = ImageDraw.Draw(im)
    for _ in range(180):
        x = random.randint(0, size - 1)
        y = random.randint(0, size - 1)
        r = random.randint(18, 64)
        v = random.randint(96, 172)
        draw.ellipse((x - r, y - r, x + r, y + r), fill=v)
    im = im.filter(ImageFilter.GaussianBlur(radius=14))
    # Subtle powder sparkle dots
    sd = ImageDraw.Draw(im)
    for _ in range(900):
        sd.point((random.randint(0, size - 1), random.randint(0, size - 1)), fill=random.randint(200, 255))
    out = TEX_OUT / "snow_sparkle_bump.png"
    im.save(out, "PNG", optimize=True)
    print(f"[TEX] snow_sparkle_bump.png -> {im.size}")


if __name__ == "__main__":
    convert_gift_images()
    generate_pine_bough("pine_bough_1.png", with_snow=False, seed=101, hue_shift=(-4, 4, 0))
    generate_pine_bough("pine_bough_2.png", with_snow=False, seed=202, hue_shift=(6, -6, 6))
    generate_pine_bough("pine_bough_snow_1.png", with_snow=True, seed=303, snow_amount=1.15, hue_shift=(-4, 2, 4))
    generate_pine_bough("pine_bough_snow_2.png", with_snow=True, seed=404, snow_amount=0.80, hue_shift=(4, -6, 8))
    generate_pine_bough("pine_bough_snow_3.png", with_snow=True, seed=505, snow_amount=1.35, hue_shift=(-6, 6, 10))
    generate_cow_socks_texture()
    generate_snow_bump()
    print("=== TEXTURES & GIFT IMAGES READY ===")
