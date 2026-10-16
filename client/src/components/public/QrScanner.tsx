import { VerificationModal } from './VerificationModal';
import { Camera, Upload, Keyboard, Clipboard, LoaderCircle, QrCode } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { decodeQrPixels, readQrImage, verificationCodeFromQr } from '../../utils/qrScanner';

export function QrScanner({ onVerifiedCode, onScanStart, onInvalid, checking = false }: { onVerifiedCode: (code: string) => void; onScanStart: () => void; onInvalid: (message: string) => void; checking?: boolean }) {
  const [method, setMethod] = useState<'scan' | 'upload' | 'code' | null>(null);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [code, setCode] = useState('');
  const [dragging, setDragging] = useState(false);
  const uploadAttempt = useRef(0);
  function close() { uploadAttempt.current += 1; setReading(false); setScanning(false); setMethod(null); setError(''); }
  function choose(next: 'scan' | 'upload' | 'code') { uploadAttempt.current += 1; setReading(false); setScanning(false); setError(''); setMethod(next); }
  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview);
  }, [preview]);
  function selectFile(next?: File) {
    if (!next) return;
    setError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(next.type)) { setError('Choose a PNG, JPG, or WebP image.'); return; }
    if (next.size > 5 * 1024 * 1024) { setError('Choose an image no larger than 5 MB.'); return; }
    setPreview(URL.createObjectURL(next));
    setFile(next);
  }
  const videoRef = useRef<HTMLVideoElement>(null);
  const mounted = useRef(false);
  const [scanning, setScanning] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const busy = reading || checking;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const acceptPayload = useCallback((payload: string) => {
    const code = verificationCodeFromQr(payload);
    setScanning(false);
    setMethod(null);
    if (!code) { onInvalid('This QR code does not contain a repository verification link. Try better lighting, hold steady, or use the code instead.'); return; }
    setError(''); onVerifiedCode(code);
  }, [onVerifiedCode, onInvalid]);

  useEffect(() => {
    if (!scanning || method !== 'scan') return;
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
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing } }, audio: false });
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
  }, [scanning, acceptPayload, facing, method]);

  async function upload() {
    if (!file) return;
    onScanStart();
    const attempt = ++uploadAttempt.current;
    setError(''); setReading(true);
    try { const payload = await readQrImage(file); if (mounted.current && attempt === uploadAttempt.current) acceptPayload(payload); }
    catch (failure) { if (mounted.current && attempt === uploadAttempt.current) { setMethod(null); onInvalid((failure instanceof Error ? failure.message : 'Unable to read QR image.') + ' Try a clear image of the entire QR code or use the code instead.'); } }
    finally { if (mounted.current && attempt === uploadAttempt.current) setReading(false); }
  }
  const methods = [
    { id: 'scan', title: 'Scan with camera', hint: 'Point your camera at a QR code.', Icon: Camera },
    { id: 'upload', title: 'Upload QR image', hint: 'Choose a saved QR image.', Icon: Upload },
    { id: 'code', title: 'Enter code', hint: 'Type the code from your record.', Icon: Keyboard },
  ] as const;
  return <section className="public-qr-scanner public-method-card" aria-label="Verification methods">
    <div className="public-method-options">
      {methods.map(({ id, title, hint, Icon }) => <button key={id} type="button" onClick={() => choose(id)} aria-haspopup="dialog">
        <Icon size={24} aria-hidden="true" /><strong>{title}</strong><span>{hint}</span>
      </button>)}
    </div>
    {method && <VerificationModal title={methods.find(item => item.id === method)!.title}
      icon={method === 'scan' ? <Camera size={24} aria-hidden="true" /> : method === 'upload' ? <Upload size={24} aria-hidden="true" /> : <Keyboard size={24} aria-hidden="true" />} onClose={close}>
    <div className="public-method-panel">
      {method === 'scan' && <>
        <div className="public-viewfinder">
          {scanning ? <><video ref={videoRef} autoPlay muted playsInline aria-label="Camera preview for QR scanning" /><span className="public-scan-line" aria-hidden="true" /></> : <QrCode size={40} strokeWidth={1} aria-hidden="true" />}
          <span className="public-viewfinder-corners" aria-hidden="true" />
        </div>
        <p>Position the entire QR code inside the viewfinder. Use good lighting and hold steady.</p>
        <div className="public-method-actions">
          {!scanning ? <button className="public-button public-button-primary" disabled={busy} onClick={() => { setError(''); onScanStart(); setScanning(true); }}>Start camera</button> : <>
            <button className="public-button" onClick={() => setFacing(value => value === 'environment' ? 'user' : 'environment')}>Switch camera</button>
            <button className="public-button" onClick={() => setScanning(false)}>Stop</button>
          </>}
        </div>
      </>}
      {method === 'upload' && <>
        <label className={'public-qr-dropzone' + (dragging ? ' public-qr-dragging' : '')}
          onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }} onDragLeave={() => setDragging(false)}
          onDrop={event => { event.preventDefault(); setDragging(false); if (!busy) selectFile(event.dataTransfer.files[0]); }}>
          <Upload size={32} aria-hidden="true" /><strong>Drop your QR image here or browse</strong><span>PNG, JPG, or WebP ? up to 5 MB</span>
          <input className="public-qr-file" aria-label="Upload QR image" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={event => { selectFile(event.target.files?.[0]); event.target.value = ''; }} />
        </label>
        {file && <div className="public-qr-selection"><img src={preview} alt="Selected QR image preview" /><span>{file.name}</span>
          <button className="public-link-button" disabled={busy} onClick={() => { setFile(null); setPreview(''); setError(''); }}>Remove</button></div>}
        <button className="public-button public-button-primary" disabled={!file || busy} onClick={() => void upload()}>{busy && <LoaderCircle className="public-spinner" size={16} aria-hidden="true" />}{busy ? 'Checking...' : 'Verify'}</button>
      </>}
      {method === 'code' && <form onSubmit={event => { event.preventDefault(); const value = code.trim(); if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) && !busy) { onScanStart(); acceptPayload(value); } else setError('Enter the complete verification code in the format shown.'); }}>
        <label htmlFor="verification-code">Verification code</label>
        <div className="public-code-field"><input id="verification-code" value={code} onChange={event => setCode(event.target.value.toUpperCase())} placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX" spellCheck={false} autoComplete="off" aria-describedby="manual-code-help" aria-invalid={Boolean(code && !verificationCodeFromQr(code))} />
          <button type="button" aria-label="Paste verification code" onClick={() => { void navigator.clipboard?.readText().then(value => setCode(value.trim().toUpperCase())).catch(() => setError('Paste the code directly into the field.')); }}><Clipboard size={18} aria-hidden="true" />Paste</button></div>
        {code && !verificationCodeFromQr(code) && <p className="public-field-help">Use the complete code in the format shown above.</p>}
        <p id="manual-code-help" className="public-field-help">Enter the complete verification code printed with the QR code.</p>
        <button className="public-button public-button-primary" type="submit" disabled={busy || !code.trim()}>Verify</button>
      </form>}
      {error && <div className="public-qr-error" role="alert"><p>{error}</p><p>Use good lighting, hold steady, or try a clear image of the entire QR code.</p>
        <div className="public-method-actions"><button className="public-button" disabled={busy} onClick={() => choose('upload')}>Upload QR image</button><button className="public-button" disabled={busy} onClick={() => choose('code')}>Enter code</button></div></div>}
      {method === 'scan' && checking && <p role="status"><LoaderCircle className="public-spinner" size={16} aria-hidden="true" /> Checking repository record...</p>}
    </div>
    <footer className="public-modal-methods"><span>Use another method</span>{methods.filter(item => item.id !== method).map(item => <button key={item.id} type="button" className="public-link-button" disabled={busy} onClick={() => choose(item.id)}>{item.title}</button>)}</footer>
    </VerificationModal>}
  </section>;
}
