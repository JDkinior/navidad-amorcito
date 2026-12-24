import * as THREE from 'three';
import type { PaperStyleId } from '../data/gifts';
import { isMobileDevice } from './perf';

export interface PaperTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const paperCache = new Map<PaperStyleId, PaperTextureSet>();
const tagCache = new Map<string, THREE.CanvasTexture>();
let glowSpriteCache: THREE.CanvasTexture | null = null;
let tornEdgeAlphaCache: THREE.CanvasTexture | null = null;

function createCanvas(size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function finalizeTexture(canvas: HTMLCanvasElement, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = isMobileDevice() ? 1 : 4;
  tex.needsUpdate = true;
  return tex;
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  points = 8,
) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI / 2;
    const r = i % 2 === 0 ? rOuter : rInner;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function drawPaperGrain(ctx: CanvasRenderingContext2D, size: number, amount = 0.04) {
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 1 + Math.random() * 2;
    const alpha = Math.random() * amount;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    ctx.fillRect(x, y, w, 1);
  }
}

export function getPaperTextures(style: PaperStyleId): PaperTextureSet {
  const cached = paperCache.get(style);
  if (cached) return cached;

  const size = 512;
  const col = createCanvas(size);
  const rgh = createCanvas(size);
  const bmp = createCanvas(size);

  // Default matte paper base in roughness (lighter = rougher) & neutral bump
  rgh.ctx.fillStyle = '#c8c8c8';
  rgh.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);

  const drawFoil = (drawFn: (ctx: CanvasRenderingContext2D) => void, color = '#e6c373') => {
    col.ctx.fillStyle = color;
    col.ctx.strokeStyle = color;
    drawFn(col.ctx);
    // Foil is much glossier (darker roughness) & slightly raised (brighter bump)
    rgh.ctx.fillStyle = '#363636';
    rgh.ctx.strokeStyle = '#363636';
    drawFn(rgh.ctx);
    bmp.ctx.fillStyle = '#d4d4d4';
    bmp.ctx.strokeStyle = '#d4d4d4';
    drawFn(bmp.ctx);
  };

  if (style === 'cranberry-botanical') {
    col.ctx.fillStyle = '#6f141e';
    col.ctx.fillRect(0, 0, size, size);
    drawFoil((ctx) => {
      for (let gy = 0; gy < 4; gy++) {
        for (let gx = 0; gx < 4; gx++) {
          const cx = gx * 128 + 64 + (gy % 2) * 32;
          const cy = gy * 128 + 64;
          drawStar(ctx, cx % size, cy, 18, 4.5, 4);
          // Botanical sprigs
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc((cx + 50) % size, cy + 36, 10, 0, Math.PI * 1.4);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc((cx + 58) % size, cy + 28, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.25;
      for (let i = 0; i < size; i += 64) {
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }, '#ecc979');
  } else if (style === 'midnight-stars') {
    const grad = col.ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#10203b');
    grad.addColorStop(1, '#193155');
    col.ctx.fillStyle = grad;
    col.ctx.fillRect(0, 0, size, size);
    drawFoil((ctx) => {
      let seed = 7;
      const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 42; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const r = 6 + rand() * 14;
        drawStar(ctx, x, y, r, r * 0.26, i % 3 === 0 ? 8 : 4);
      }
      for (let i = 0; i < 60; i++) {
        ctx.beginPath();
        ctx.arc(rand() * size, rand() * size, 1.8 + rand() * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }, '#f5d88f');
  } else if (style === 'emerald-tartan') {
    col.ctx.fillStyle = '#0d3f2a';
    col.ctx.fillRect(0, 0, size, size);
    col.ctx.fillStyle = 'rgba(130, 26, 36, 0.42)';
    for (let i = 0; i < size; i += 128) {
      col.ctx.fillRect(i + 24, 0, 26, size);
      col.ctx.fillRect(0, i + 24, size, 26);
    }
    col.ctx.fillStyle = 'rgba(8, 25, 16, 0.45)';
    for (let i = 0; i < size; i += 128) {
      col.ctx.fillRect(i + 80, 0, 18, size);
      col.ctx.fillRect(0, i + 80, size, 18);
    }
    drawFoil((ctx) => {
      ctx.lineWidth = 3;
      for (let i = 0; i < size; i += 128) {
        ctx.beginPath();
        ctx.moveTo(i + 37, 0);
        ctx.lineTo(i + 37, size);
        ctx.moveTo(0, i + 37);
        ctx.lineTo(size, i + 37);
        ctx.stroke();
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(i + 94, 0);
        ctx.lineTo(i + 94, size);
        ctx.moveTo(0, i + 94);
        ctx.lineTo(size, i + 94);
        ctx.stroke();
        ctx.lineWidth = 3;
      }
    }, '#e8c46f');
  } else if (style === 'ivory-holly') {
    col.ctx.fillStyle = '#f2e8d5';
    col.ctx.fillRect(0, 0, size, size);
    // Painted holly leaves & crimson berries (Mom's special gift!)
    for (let gy = 0; gy < 4; gy++) {
      for (let gx = 0; gx < 4; gx++) {
        const cx = gx * 128 + 64 + (gy % 2 ? 20 : -12);
        const cy = gy * 128 + 64;
        col.ctx.fillStyle = '#2e5d3e';
        for (const ang of [-0.5, 0.5, Math.PI - 0.3]) {
          col.ctx.save();
          col.ctx.translate(cx, cy);
          col.ctx.rotate(ang);
          col.ctx.beginPath();
          col.ctx.ellipse(22, 0, 22, 10, 0, 0, Math.PI * 2);
          col.ctx.fill();
          col.ctx.restore();
        }
        col.ctx.fillStyle = '#b4222f';
        for (const [bx, by] of [
          [-5, -4],
          [5, -3],
          [0, 5],
        ]) {
          col.ctx.beginPath();
          col.ctx.arc(cx + bx, cy + by, 5.5, 0, Math.PI * 2);
          col.ctx.fill();
        }
      }
    }
    drawFoil((ctx) => {
      ctx.lineWidth = 2.5;
      for (let gy = 0; gy < 4; gy++) {
        for (let gx = 0; gx < 4; gx++) {
          const cx = gx * 128;
          const cy = gy * 128;
          drawStar(ctx, cx, cy, 12, 3, 4);
        }
      }
      ctx.strokeRect(4, 4, size - 8, size - 8);
    }, '#c99b44');
  } else if (style === 'sapphire-constellation') {
    const grad = col.ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#1e1f4d');
    grad.addColorStop(1, '#2b255f');
    col.ctx.fillStyle = grad;
    col.ctx.fillRect(0, 0, size, size);
    drawFoil((ctx) => {
      ctx.lineWidth = 1.6;
      const pts = [
        [60, 80], [140, 60], [190, 140], [120, 190], [60, 80],
        [310, 90], [410, 130], [370, 220], [280, 190], [310, 90],
        [100, 320], [180, 360], [150, 440], [70, 410],
        [340, 340], [440, 390], [390, 470],
      ];
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i === 0 || i === 5 || i === 10 || i === 14) ctx.moveTo(pts[i][0], pts[i][1]);
        else ctx.lineTo(pts[i][0], pts[i][1]);
      }
      ctx.stroke();
      for (const [x, y] of pts) drawStar(ctx, x, y, 8, 2.2, 4);
      // Crescent moons
      ctx.beginPath();
      ctx.arc(256, 260, 26, 0.4, Math.PI * 1.9);
      ctx.arc(266, 254, 21, Math.PI * 1.85, 0.45, true);
      ctx.fill();
    }, '#f4d996');
  } else {
    // champagne-snow
    col.ctx.fillStyle = '#d9c3a2';
    col.ctx.fillRect(0, 0, size, size);
    drawFoil((ctx) => {
      ctx.lineWidth = 3;
      for (let gy = 0; gy < 4; gy++) {
        for (let gx = 0; gx < 4; gx++) {
          const cx = gx * 128 + 64 + (gy % 2) * 32;
          const cy = gy * 128 + 64;
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3;
            ctx.beginPath();
            ctx.moveTo(cx % size, cy);
            ctx.lineTo((cx % size) + Math.cos(a) * 24, cy + Math.sin(a) * 24);
            ctx.stroke();
          }
          drawStar(ctx, cx % size, cy, 8, 3, 6);
        }
      }
    }, '#fff2d2');
  }

  drawPaperGrain(col.ctx, size, 0.045);
  drawPaperGrain(bmp.ctx, size, 0.08);

  const set: PaperTextureSet = {
    map: finalizeTexture(col.canvas, true),
    roughnessMap: finalizeTexture(rgh.canvas, false),
    bumpMap: finalizeTexture(bmp.canvas, false),
  };
  paperCache.set(style, set);
  return set;
}

export function getGlowSpriteTexture(): THREE.CanvasTexture {
  if (glowSpriteCache) return glowSpriteCache;
  const size = 128;
  const { canvas, ctx } = createCanvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.28, 'rgba(255, 248, 228, 0.85)');
  g.addColorStop(0.65, 'rgba(255, 232, 180, 0.22)');
  g.addColorStop(1, 'rgba(255, 232, 180, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  glowSpriteCache = tex;
  return tex;
}

export function getTornEdgeAlphaTexture(): THREE.CanvasTexture {
  if (tornEdgeAlphaCache) return tornEdgeAlphaCache;
  const size = 256;
  const { canvas, ctx } = createCanvas(size);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  tornEdgeAlphaCache = finalizeTexture(canvas, false);
  return tornEdgeAlphaCache;
}

export function getGiftTagTexture(
  toLabel: string,
  fromLabel: string,
  subtitle: string,
  isMom: boolean,
): THREE.CanvasTexture {
  const key = `${toLabel}|${fromLabel}|${subtitle}|${isMom}`;
  const cached = tagCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm parchment card
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, isMom ? '#fff6e1' : '#fcf5e8');
  bg.addColorStop(1, isMom ? '#f2dfba' : '#ebd9ba');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Inner ornamental border
  ctx.strokeStyle = isMom ? '#b52a36' : '#c0933b';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  // Eyelet mark on top-left
  ctx.fillStyle = '#c89b3c';
  ctx.beginPath();
  ctx.arc(58, 56, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#38251a';
  ctx.beginPath();
  ctx.arc(58, 56, 9, 0, Math.PI * 2);
  ctx.fill();

  // Text
  ctx.fillStyle = '#3f2818';
  ctx.textAlign = 'center';
  ctx.font = 'italic 600 30px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(toLabel, w / 2 + 12, 92);

  ctx.fillStyle = isMom ? '#9b1c28' : '#7b222a';
  ctx.font = '700 44px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(fromLabel, w / 2, 168);

  // Gold divider
  ctx.strokeStyle = '#c99c43';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 120, 200);
  ctx.lineTo(w / 2 + 120, 200);
  ctx.stroke();

  ctx.fillStyle = '#6d5034';
  ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, w / 2, 248);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.anisotropy = isMobileDevice() ? 1 : 4;
  tex.needsUpdate = true;
  tagCache.set(key, tex);
  return tex;
}
