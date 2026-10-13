import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Button, Modal } from './ui';
import { CROP_OUTPUT, CROP_VIEWPORT, MAX_CROP_ZOOM, centeredOffset, clampOffset, coverScale, cropRectangle, zoomOffset, type CropOffset, type CropSize } from '../utils/profilePhotoCrop';

function renderCrop(image: HTMLImageElement, offset: CropOffset, scale: number, viewport: number): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = CROP_OUTPUT; canvas.height = CROP_OUTPUT;
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new Error('Image editing is unavailable in this browser.'));
  const source = cropRectangle(offset, scale, viewport);
  context.fillStyle = '#fff'; // Transparent PNG areas become white in the JPEG.
  context.fillRect(0, 0, CROP_OUTPUT, CROP_OUTPUT);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, source.x, source.y, source.size, source.size, 0, 0, CROP_OUTPUT, CROP_OUTPUT);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob
    ? resolve(new File([blob], 'profile-photo.jpg', { type: 'image/jpeg' }))
    : reject(new Error('Unable to prepare the cropped photo.')), 'image/jpeg', 0.9));
}

// Drag to reposition and zoom to resize; the saved photo is a 512px square JPEG of the visible area.
export function ProfilePhotoCropper({ file, busy, onCancel, onSave }: {
  file: File; busy: boolean; onCancel: () => void; onSave: (cropped: File) => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const drag = useRef<{ pointerId: number; startX: number; startY: number; origin: CropOffset } | null>(null);
  const viewportRef = useRef(CROP_VIEWPORT);
  const [viewport, setViewport] = useState(CROP_VIEWPORT);
  const [url, setUrl] = useState<string | null>(null);
  const [natural, setNatural] = useState<CropSize | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<CropOffset>({ x: 0, y: 0 });
  const [error, setError] = useState('');
  // Mounted once per chosen file (keyed by the parent), so state starts fresh for each image.
  useEffect(() => {
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result === 'string') setUrl(reader.result); };
    reader.onerror = () => setError('This image could not be opened.');
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);
  // The preview shrinks on narrow screens; offsets scale with it so the framed area stays the same.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.min(CROP_VIEWPORT, Math.floor(entry.contentRect.width));
      const previous = viewportRef.current;
      if (next <= 0 || next === previous) return;
      viewportRef.current = next;
      setViewport(next);
      setOffset(current => ({ x: current.x * next / previous, y: current.y * next / previous }));
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);
  const scale = natural ? coverScale(natural, viewport) * zoom : 1;

  function changeZoom(next: number) {
    if (!natural) return;
    const value = Math.min(MAX_CROP_ZOOM, Math.max(1, next));
    const base = coverScale(natural, viewport);
    setOffset(current => zoomOffset(current, natural, base * zoom, base * value, viewport));
    setZoom(value);
  }
  function move(dx: number, dy: number, origin = offset) {
    if (natural) setOffset(clampOffset({ x: origin.x + dx, y: origin.y + dy }, natural, scale, viewport));
  }
  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, origin: offset };
  }
  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current;
    if (active?.pointerId === event.pointerId) move(event.clientX - active.startX, event.clientY - active.startY, active.origin);
  }
  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 20 : 5;
    const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[event.key]) { event.preventDefault(); move(...moves[event.key]); }
    else if (event.key === '+' || event.key === '=') { event.preventDefault(); changeZoom(zoom + 0.1); }
    else if (event.key === '-') { event.preventDefault(); changeZoom(zoom - 0.1); }
  }
  async function save() {
    if (!imageRef.current || !natural) return;
    try { onSave(await renderCrop(imageRef.current, offset, scale, viewport)); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to prepare the cropped photo.'); }
  }

  return <Modal title="Crop profile photo" className="photo-crop-modal" open onClose={() => { if (!busy) onCancel(); }}
    footer={<>
      <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>Cancel</Button>
      <Button type="button" variant="primary" disabled={busy || !natural} onClick={() => void save()}>{busy ? 'Saving…' : 'Save photo'}</Button>
    </>}>
    <div className="photo-cropper" ref={frameRef}>
      <div className="photo-cropper-viewport" style={{ width: viewport, height: viewport }} tabIndex={0} role="group"
        aria-label="Photo crop area. Drag or use arrow keys to reposition; plus and minus keys zoom."
        onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
        onKeyDown={keyDown}>
        {url && <img ref={imageRef} src={url} alt="" draggable={false} onError={() => setError('This image could not be opened.')}
          onLoad={event => {
            const size = { width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight };
            setNatural(size); setOffset(centeredOffset(size, coverScale(size, viewport), viewport));
          }}
          style={natural ? { width: natural.width * scale, height: natural.height * scale, transform: `translate(${offset.x}px, ${offset.y}px)` } : { visibility: 'hidden' }} />}
        <span className="photo-cropper-mask" aria-hidden="true" />
      </div>
      <div className="photo-cropper-controls" style={{ width: viewport }}>
        <div className="photo-cropper-zoom">
          <label htmlFor="photo-crop-zoom">Zoom</label>
          <input id="photo-crop-zoom" type="range" min={1} max={MAX_CROP_ZOOM} step={0.01} value={zoom} disabled={!natural || busy}
            onChange={event => changeZoom(Number(event.target.value))} />
        </div>
        <p className="photo-cropper-hint">Drag to reposition your photo.</p>
        {error && <p className="submit-field-error" role="alert">{error}</p>}
      </div>
    </div>
  </Modal>;
}
