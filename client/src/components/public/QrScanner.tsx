import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { decodeQrPixels, readQrImage, verificationCodeFromQr } from '../../utils/qrScanner';

export function QrScanner({ onVerifiedCode, onScanStart }: { onVerifiedCode: (code: string) => void; onScanStart: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const mounted = useRef(false);
  const [scanning, setScanning] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const acceptPayload = useCallback((payload: string) => {
    const code = verificationCodeFromQr(payload);
    setScanning(false);
    if (!code) { setError('This QR code does not contain a repository verification link.'); return; }
    setError(''); onVerifiedCode(code);
  }, [onVerifiedCode]);

  useEffect(() => {
    if (!scanning) return;
    let active = true;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const onHidden = () => { if (document.hidden) setScanning(false); };
    document.addEventListener('visibilitychange', onHidden);
    function scan() {
      if (!active || !video || !context) return;
      try {
        if (video.readyState >= 2 && video.videoWidth && video.videoHeight) {
          const scale = Math.min(1, 900 / Math.max(video.videoWidth, video.videoHeight));
          canvas.width = Math.round(video.videoWidth * scale); canvas.height = Math.round(video.videoHeight * scale);
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const payload = decodeQrPixels(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
          if (payload) { acceptPayload(payload); return; }
        }
        timer = setTimeout(scan, 200);
      } catch { setError('Unable to scan the camera image. Try uploading a QR image.'); setScanning(false); }
    }
    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia || !context || !video) throw new Error('Camera unavailable. Open this page using HTTPS or upload a QR image.');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        if (!active) { stream.getTracks().forEach(track => track.stop()); return; }
        video.srcObject = stream; await video.play();
        if (active) scan();
      } catch (failure) {
        if (!active) return;
        setError(failure instanceof Error && failure.name === 'NotAllowedError' ? 'Camera access was denied. Allow camera access or upload a QR image.' : failure instanceof Error && failure.name === 'NotFoundError' ? 'No camera found. Upload a QR image instead.' : failure instanceof Error ? failure.message : 'Unable to open the camera. Upload a QR image instead.');
        setScanning(false);
      }
    })();
    return () => {
      active = false; clearTimeout(timer); document.removeEventListener('visibilitychange', onHidden);
      stream?.getTracks().forEach(track => track.stop());
      if (video) video.srcObject = null;
    };
  }, [scanning, acceptPayload]);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    onScanStart();
    setError(''); setReading(true);
    try { const payload = await readQrImage(file); if (mounted.current) acceptPayload(payload); }
    catch (failure) { if (mounted.current) setError(failure instanceof Error ? failure.message : 'Unable to read QR image.'); }
    finally { if (mounted.current) setReading(false); }
  }
  return <section className="public-qr-scanner" aria-labelledby="qr-scan-heading">
    <h2 id="qr-scan-heading">Scan verification QR code</h2>
    <p>Point your camera at the manuscript’s QR code, or choose a saved QR image.</p>
    {scanning && <div className="public-qr-camera"><video ref={videoRef} autoPlay muted playsInline aria-label="Camera preview for QR scanning" /><p role="status">Position the entire QR code inside the camera view.</p></div>}
    <div className="public-qr-actions">
      <button className="public-button public-button-primary" type="button" disabled={reading} onClick={() => { setError(''); if (!scanning) onScanStart(); setScanning(value => !value); }}>{scanning ? 'Stop camera' : 'Scan with camera'}</button>
      <div className="public-field"><label htmlFor="qr-image">Upload QR image</label><input id="qr-image" type="file" accept="image/*" disabled={reading || scanning} onChange={event => void upload(event)} /></div>
    </div>
    {reading && <p role="status">Reading QR image...</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
