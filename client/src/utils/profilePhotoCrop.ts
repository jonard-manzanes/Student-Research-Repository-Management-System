// Square crop math for profile photos. Offsets are the image's top-left position inside the viewport, in viewport pixels.
export type CropOffset = { x: number; y: number };
export type CropSize = { width: number; height: number };

export const CROP_VIEWPORT = 250;
export const CROP_OUTPUT = 512;
export const MAX_CROP_ZOOM = 3;

// Scale at zoom 1: the image just covers the square viewport.
export const coverScale = (image: CropSize, viewport = CROP_VIEWPORT) => Math.max(viewport / image.width, viewport / image.height);

// Keep the viewport fully covered by the image.
export function clampOffset(offset: CropOffset, image: CropSize, scale: number, viewport = CROP_VIEWPORT): CropOffset {
  const minX = Math.min(0, viewport - image.width * scale);
  const minY = Math.min(0, viewport - image.height * scale);
  return { x: Math.min(0, Math.max(minX, offset.x)), y: Math.min(0, Math.max(minY, offset.y)) };
}

export function centeredOffset(image: CropSize, scale: number, viewport = CROP_VIEWPORT): CropOffset {
  return { x: (viewport - image.width * scale) / 2, y: (viewport - image.height * scale) / 2 };
}

// Rescale around the viewport centre so zooming does not jump to a corner.
export function zoomOffset(offset: CropOffset, image: CropSize, fromScale: number, toScale: number, viewport = CROP_VIEWPORT): CropOffset {
  const centre = viewport / 2;
  return clampOffset({
    x: centre - ((centre - offset.x) / fromScale) * toScale,
    y: centre - ((centre - offset.y) / fromScale) * toScale,
  }, image, toScale, viewport);
}

// Source rectangle (in natural image pixels) that the viewport currently shows.
export function cropRectangle(offset: CropOffset, scale: number, viewport = CROP_VIEWPORT) {
  return { x: 0 - offset.x / scale, y: 0 - offset.y / scale, size: viewport / scale }; // 0 - n avoids -0.
}
