import { useEffect, useRef, useState } from "react";
import { getStudentManuscriptPdf } from "../services/manuscriptService";

// One private PDF resource is shared by the detail page's document controls.
// It is discarded on document/session changes, refresh, or unmount.
export function useManuscriptPdf(token: string | null, manuscriptId: number, fileName: string, versionNumber?: number, loadFile = getStudentManuscriptPdf) {
  const key = JSON.stringify([token, manuscriptId, fileName, versionNumber]);
  const [state, setState] = useState({ key, previewUrl: "", loading: null as "preview" | "download" | null, error: "" });
  const controller = useRef<AbortController | null>(null);
  const urls = useRef(new Set<string>());
  const cachedPdf = useRef<{ key: string; blob: Blob } | null>(null);
  const previewUrl = state.key === key ? state.previewUrl : "";
  useEffect(() => {
    const activeUrls = urls.current;
    return () => {
      controller.current?.abort();
      activeUrls.forEach(url => URL.revokeObjectURL(url));
      activeUrls.clear();
      cachedPdf.current = null;
    };
  }, [key, loadFile]);
  function closePreview() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      urls.current.delete(previewUrl);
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
      const blob = cachedPdf.current?.key === key ? cachedPdf.current.blob : await loadFile(token, manuscriptId, request.signal);
      if (request.signal.aborted) return;
      if (blob.type !== "application/pdf") throw new Error("The file response is not a PDF. Please try again.");
      cachedPdf.current = { key, blob };
      const url = URL.createObjectURL(blob);
      urls.current.add(url);
      if (action === "preview") {
        closePreview();
        setState(current => ({ ...current, key, previewUrl: url }));
      } else {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = fileName;
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => {
          if (urls.current.delete(url)) URL.revokeObjectURL(url);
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
