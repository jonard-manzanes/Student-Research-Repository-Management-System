import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { API_ORIGIN } from '../../config/api';
import { PublicPageHeader } from '../../components/public/RepositoryUI';
import { VerificationResult } from '../../components/public/VerificationResult';
import type { PublicVerification } from '../../types/verification';
import { QrScanner } from '../../components/public/QrScanner';
export default function QrVerificationPage() {
  const [params, setParams] = useSearchParams();
  const submitted = params.get('code')?.trim() || '';
  const [scanAttempt, setScanAttempt] = useState(0);
  const [result, setResult] = useState<{ code: string; record?: PublicVerification; error?: string } | null>(null);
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
  const verify = useCallback((code: string) => { setResult(null); setScanAttempt(value => value + 1); setParams({ code }); }, [setParams]);
  const startScan = useCallback(() => { setResult(null); setParams({}); }, [setParams]);
  return <div className="public-container public-page">
    <PublicPageHeader title="Verify" description="Scan a manuscript QR code to check its approval or repository provenance." />
    <QrScanner onVerifiedCode={verify} onScanStart={startScan} />
    {submitted && <section className="public-verify-result" role="status">
      {result?.code !== submitted ? <p>Checking repository record...</p> : result.error ? <p>{result.error}</p> : result.record && <VerificationResult record={result.record} />}
    </section>}
    <p className="public-field-help">Verification confirms the recorded approval or provenance. Manuscript files remain protected.</p>
  </div>;
}
