import { ShieldCheck, Search, QrCode, ClipboardCheck, BadgeCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { API_ORIGIN } from '../../config/api';
import { MobileAppDownload } from '../../components/public/MobileAppDownload';
import { PublicPageHeader } from '../../components/public/RepositoryUI';
import { VerificationResult } from '../../components/public/VerificationResult';
import type { PublicVerification } from '../../types/verification';
import { QrScanner } from '../../components/public/QrScanner';
export default function QrVerificationPage() {
  const [params, setParams] = useSearchParams();
  const submitted = params.get('code')?.trim() || '';
  const [scanAttempt, setScanAttempt] = useState(0);
  const [result, setResult] = useState<{ code: string; record?: PublicVerification; error?: string } | null>(null);
  const resultRef = useRef<HTMLElement>(null);
  const [invalid, setInvalid] = useState('');
  const invalidQr = useCallback((message: string) => { setInvalid(message); setResult(null); setParams({}); }, [setParams]);
  const [methodKey, setMethodKey] = useState(0);
  const checking = Boolean(submitted && result?.code !== submitted);
  useEffect(() => { if (result || invalid) resultRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest' }); }, [result, invalid]);
  useEffect(() => {
    if (!submitted) return;
    const controller = new AbortController();
    fetch(API_ORIGIN + '/api/repository/verify/' + encodeURIComponent(submitted), { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.message || 'Verification record not found.');
    if (!controller.signal.aborted) setResult({ code: submitted, record: data.data });
      }).catch(error => {
    if (!controller.signal.aborted) setResult({ code: submitted, error: error instanceof Error ? error.message : 'Could not verify the record.' });
      });
    return () => controller.abort();
  }, [submitted, scanAttempt]);
  const verify = useCallback((code: string) => { setInvalid(''); setResult(null); setScanAttempt(value => value + 1); setParams({ code }); }, [setParams]);
  const startScan = useCallback(() => { setInvalid(''); setResult(null); setParams({}); }, [setParams]);
  return <div className="public-container public-page">
    <PublicPageHeader title="Verify" description="Scan a manuscript QR code to check its approval or repository provenance." />
    <QrScanner key={methodKey} onVerifiedCode={verify} onScanStart={startScan} onInvalid={invalidQr} checking={checking} />
    {(submitted || invalid) && <section ref={resultRef} className="public-verify-result public-verification-result" aria-live="polite" aria-busy={checking}>
    {invalid ? <div className="public-verify-missing"><QrCode size={40} aria-hidden="true" /><h2>Invalid or unreadable QR</h2><p>{invalid}</p><button className="public-button" onClick={startScan}>Try another method</button></div> : result?.code !== submitted ? <p>Checking repository record...</p> : result.error ? <div className="public-verify-missing"><Search size={40} aria-hidden="true" /><h2>{/not found|404/i.test(result.error) ? 'No record matches this code' : 'Verification unavailable'}</h2><p>{result.error}</p><button className="public-button" onClick={() => { startScan(); setMethodKey(value => value + 1); }}>Try another method</button></div> : result.record && <><div className="public-verified-badge"><ShieldCheck size={20} aria-hidden="true" />Verified</div><VerificationResult record={result.record} /><dl className="public-verification-metadata"><div><dt>Department</dt><dd>Not provided in this verification record</dd></div><div><dt>Adviser</dt><dd>Not provided in this verification record</dd></div>{result.record.source_type === 'student_submission' && <div><dt>Research year</dt><dd>Not provided in this verification record</dd></div>}</dl></>}
    </section>}
    <section className="public-verification-steps" aria-labelledby="verification-how"><h2 id="verification-how">How verification works</h2><ol>
      <li><QrCode size={24} aria-hidden="true" /><span>Get the QR or code</span></li>
      <li><ClipboardCheck size={24} aria-hidden="true" /><span>Check it here</span></li>
      <li><BadgeCheck size={24} aria-hidden="true" /><span>See the recorded approval</span></li>
    </ol></section>
    <MobileAppDownload id="mobile-app-title" title="Verify on the go" />
    <p className="public-field-help">Verification confirms the recorded approval or provenance. Manuscript files remain protected.</p>
  </div>;
}
