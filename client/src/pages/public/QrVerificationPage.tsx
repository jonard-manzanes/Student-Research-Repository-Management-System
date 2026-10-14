import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { API_ORIGIN } from '../../config/api';
import { PublicPageHeader } from '../../components/public/RepositoryUI';
type Verification = { title: string; research_year: number; verification_id: string; verification_scope: string };
export default function QrVerificationPage() {
  const [params, setParams] = useSearchParams();
  const submitted = params.get('code')?.trim() || '';
  const [code, setCode] = useState(submitted);
  const [result, setResult] = useState<{ code: string; record?: Verification; error?: string } | null>(null);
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
  }, [submitted]);
  function verify(event: FormEvent) { event.preventDefault(); setParams(code.trim() ? { code: code.trim() } : {}); }
  return <div className="public-container public-page">
    <PublicPageHeader title="Verify" description="Verify the provenance of a historical repository record using its recorded identifier." />
    <form className="public-verify-form" onSubmit={verify}>
      <div className="public-field"><label htmlFor="verification-code">Repository identifier</label>
        <input id="verification-code" required value={code} onChange={event => setCode(event.target.value)} /></div>
      <button className="public-button public-button-primary" type="submit">Verify Record</button>
    </form>
    {submitted && <section className="public-verify-result" role="status">
      {result?.code !== submitted ? <p>Checking repository record?</p> : result.error ? <p>{result.error}</p> : result.record && <>
        <h2>Verified Repository Record</h2><p>{result.record.title}</p>
        <p>Research year: {result.record.research_year}</p><p className="public-mono">{result.record.verification_id}</p>
        <p>{result.record.verification_scope}</p>
      </>}
    </section>}
    <p className="public-field-help">Student manuscript approval does not create a QR verification identifier.</p>
  </div>;
}
