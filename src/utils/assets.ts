/**
 * Resolves static assets relative to Vite's BASE_URL so GitHub Pages
 * subpaths (https://user.github.io/repo/) and localhost both work cleanly.
 */
export function assetUrl(path: string): string {
  const clean = path.replace(/^\/+/, '');
  return `${import.meta.env.BASE_URL}${clean}`;
}

/** Local Draco WASM decoder copied into public/draco/ (zero CDN dependency). */
export const DRACO_PATH = assetUrl('draco/');
