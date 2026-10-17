import { retainPdfUrl } from '../services/privatePdfCache';
import { useEffect, useRef, useState } from "react";
import { getStudentManuscriptPdf } from "../services/manuscriptService";

// One private PDF resource is shared by the detail page's document controls.
// The service retains validated bytes/URLs across routes within a bounded private session cache.
export function useManuscriptPdf(token: string | null, manuscriptId: number, fileName: string, versionNumber?: number, loadFile = getStudentManuscriptPdf) {
  const key = JSON.stringify([token, manuscriptId, fileName, versionNumber]);
  const [state, setState] = useState({ key, previewUrl: "", loading: null as "preview" | "download" | null, error: "" });
  const controller = useRef<AbortController | null>(null);
  const urls = useRef(new Set<ReturnType<typeof retainPdfUrl>>());
  const previewLease = useRef<ReturnType<typeof retainPdfUrl> | null>(null);
  const cachedPdf = useRef<{ key: string; blob: Blob } | null>(null);
  const previewUrl = state.key === key ? state.previewUrl : "";
  useEffect(() => {
    const activeUrls = urls.current;
    return () => {
      controller.current?.abort();
      activeUrls.forEach(lease => lease.release());
      previewLease.current = null;
      activeUrls.clear();
      cachedPdf.current = null;
    };
  }, [key, loadFile]);
  function closePreview() {
    if (previewLease.current) {
      previewLease.current.release();
      urls.current.delete(previewLease.current);
      previewLease.current = null;
    }
    setState(current => ({ ...current, key, previewUrl: "" }));
  }
  async function loadPdf(action: "preview" | "download") {
    // Ignore another control's click while the shared request is in flight.
    if (controller.current && !controller.current.signal.aborted) return;
    const request = new AbortController();
    controller.current = request;
    setState(current => ({ key, previewUrl: current.key === key ? current.previewUrl : "", loading: action, error: "" }));
    try {
      const blob = cachedPdf.current?.key === key ? cachedPdf.current.blob : await loadFile(token, manuscriptId, request.signal, versionNumber);
      if (request.signal.aborted) return;
      if (blob.type !== "application/pdf") throw new Error("The file response is not a PDF. Please try again.");
      cachedPdf.current = { key, blob };
      const lease = retainPdfUrl(blob), url = lease.url;
      urls.current.add(lease);
      if (action === "preview") {
        closePreview();
        previewLease.current = lease;
        setState(current => ({ ...current, key, previewUrl: url }));
      } else {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = fileName;
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => {
          if (urls.current.delete(lease)) lease.release();
        }, 1000);
      }
    } catch (failure) {
      if (!request.signal.aborted) setState(current => ({ ...current, error: failure instanceof Error ? failure.message : "Unable to load the PDF." }));
    } finally {
      if (!request.signal.aborted) setState(current => ({ ...current, loading: null }));
      if (controller.current === request) controller.current = null;
    }
  }
  return { previewUrl, loading: state.key === key ? state.loading : null, error: state.key === key ? state.error : "", loadPdf, closePreview };
}
