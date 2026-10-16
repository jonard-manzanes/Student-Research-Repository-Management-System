import jsQR from 'jsqr';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Extract an identifier only. Scanned URLs are never opened or fetched directly.
export function verificationCodeFromQr(payload: string): string | null {
  const value = payload.trim();
  if (UUID.test(value)) return value.toLowerCase();
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    const code = /^\/verify\/?$/.test(url.pathname) ? url.searchParams.get('code') : url.pathname.match(/^\/verify\/([^/]+)\/?$/)?.[1];
    return code && UUID.test(code) ? code.toLowerCase() : null;
  } catch { return null; }
}

export function decodeQrPixels(data: Uint8ClampedArray, width: number, height: number): string | null {
  return jsQR(data, width, height, { inversionAttempts: 'attemptBoth' })?.data || null;
}

export function readQrImage(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return Promise.reject(new Error('Choose an image in PNG, JPG, or WebP format containing the verification QR code.'));
  if (file.size > 5 * 1024 * 1024) return Promise.reject(new Error('Choose a QR image no larger than 5 MB.'));
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      try {
        const scale = Math.min(1, 2000 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) throw new Error('Image scanning is unavailable in this browser.');
        context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const payload = decodeQrPixels(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
        if (!payload) throw new Error('No QR code found. Try a clearer image showing the entire code.');
        resolve(payload);
      } catch (error) { reject(error); }
      finally { URL.revokeObjectURL(url); }
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Unable to read this image. Try a PNG, JPEG or WebP image.')); };
    image.src = url;
  });
}
