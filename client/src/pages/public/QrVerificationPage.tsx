export default function QrVerificationPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">QR verification</p>
        <h1 className="text-3xl font-bold text-slate-900">Verify QR code authenticity</h1>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor="qr-code-input">QR code value</label>
          <input
            id="qr-code-input"
            className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-500"
            placeholder="Paste the QR verification code"
          />
          <button className="mt-4 rounded-md bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800" type="button">
            Verify authenticity
          </button>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Verification result</h2>
          <div className="mt-4 space-y-3 text-sm text-slate-600">
            <p><span className="font-semibold text-slate-800">Status:</span> Approved / archived copy verified</p>
            <p><span className="font-semibold text-slate-800">Approved version:</span> v3.1</p>
            <p><span className="font-semibold text-slate-800">Archive metadata:</span> Publicly archived and linked to the approved record</p>
          </div>
        </section>
      </div>
    </div>
  );
}
