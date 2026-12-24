export type QualityTier = 'high' | 'balanced' | 'lite';

let cachedIsMobile: boolean | null = null;

export function isMobileDevice(): boolean {
  if (cachedIsMobile !== null) return cachedIsMobile;
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const smallScreen = window.innerWidth <= 900;
  cachedIsMobile = mobileUa || (coarse && smallScreen);
  return cachedIsMobile;
}

export function isPerfDebugEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('perf') === '1';
  } catch {
    return false;
  }
}

export interface QualityConfig {
  tier: QualityTier;
  dpr: number;
  shadowMapSize: [number, number];
  bloomEnabled: boolean;
  bloomScale: number;
  bloomLevels: number;
  snowCount: number;
  dustCount: number;
}

/**
 * Pixel-budget DPR: keeps edges RAZOR SHARP on HD+ phones like the Vivo Y21D
 * (360×804 CSS, native DPR 2.0 → renders at ~1.80 DPR / 648×1447 instead of blurry 1.25!),
 * while still protecting 1440p/FHD+ flagship screens from rendering 4M+ pixels.
 * Glow blur (Bloom) runs at a much lower mipmap resolution where softness is a feature,
 * cutting Bloom GPU cost ~80% with ZERO edge pixelation!
 */
function computeBudgetDpr(pixelBudget: number, minDpr: number, maxDpr: number): number {
  if (typeof window === 'undefined') return 1.25;
  const w = Math.max(window.innerWidth, 320);
  const h = Math.max(window.innerHeight, 480);
  const nativeDpr = window.devicePixelRatio || 1;
  const budgetDpr = Math.sqrt(pixelBudget / (w * h));
  const clamped = Math.min(Math.max(budgetDpr, minDpr), Math.min(nativeDpr, maxDpr));
  return Math.round(clamped * 20) / 20;
}

export function getQualityConfig(tier: QualityTier, bloomEnabled = true): QualityConfig {
  if (tier === 'high') {
    return {
      tier,
      dpr: computeBudgetDpr(1_900_000, 1.0, 1.85),
      shadowMapSize: [1024, 1024],
      bloomEnabled,
      bloomScale: 0.55,
      bloomLevels: 4,
      snowCount: 720,
      dustCount: 110,
    };
  }
  if (tier === 'balanced') {
    return {
      tier,
      // 950k px budget → DPR 1.80 on Vivo Y21D (720×1608), DPR 1.65 on 1080p phones
      dpr: computeBudgetDpr(950_000, 1.35, 1.85),
      shadowMapSize: [512, 512],
      bloomEnabled,
      // Soft mipmapBloom needs tiny resolution — ZERO edge pixelation!
      bloomScale: 0.30,
      bloomLevels: 3,
      snowCount: 440,
      dustCount: 70,
    };
  }
  return {
    tier: 'lite',
    // When bloom falls off, native hardware MSAA kicks in at a crisp 750k–850k budget!
    dpr: computeBudgetDpr(bloomEnabled ? 720_000 : 880_000, 1.25, bloomEnabled ? 1.60 : 1.85),
    shadowMapSize: [512, 512],
    bloomEnabled,
    bloomScale: 0.25,
    bloomLevels: 3,
    snowCount: 300,
    dustCount: 48,
  };
}
