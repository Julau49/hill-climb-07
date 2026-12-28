import { ASSETS_MANIFEST } from './assetsManifest';
import type { LoadedAssets } from './CarRenderer';

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function loadAllAssets(): Promise<LoadedAssets> {
  const entries = Object.entries(ASSETS_MANIFEST);
  const images: Record<string, HTMLImageElement> = {};
  await Promise.all(
    entries.map(async ([key, meta]) => {
      const img = await loadImage(meta.url);
      if (img) images[key] = img;
    })
  );
  return { images, ready: true };
}
