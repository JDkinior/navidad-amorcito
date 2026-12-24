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

export function getQualityConfig(tier: QualityTier, bloomEnabled = true): QualityConfig {
  if (tier === 'high') {
    return {
      tier,
      dpr: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 1.75),
      shadowMapSize: [1024, 1024],
      bloomEnabled,
      bloomScale: 0.65,
      bloomLevels: 5,
      snowCount: 720,
      dustCount: 110,
    };
  }
  if (tier === 'balanced') {
    return {
      tier,
      dpr: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 1.25),
      shadowMapSize: [512, 512],
      bloomEnabled,
      bloomScale: 0.45,
      bloomLevels: 4,
      snowCount: 480,
      dustCount: 75,
    };
  }
  return {
    tier: 'lite',
    dpr: 1.0,
    shadowMapSize: [512, 512],
    bloomEnabled,
    bloomScale: 0.35,
    bloomLevels: 3,
    snowCount: 360,
    dustCount: 55,
  };
}
