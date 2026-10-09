import { useEffect, useRef, useState } from "react";
import { getStudentManuscriptPdf } from "../services/manuscriptService";

// The caller keys its file controls by manuscript/version so private URLs never
// carry over to a different document. All URLs and pending reads are cleaned up.
export function useManuscriptPdf(token: string | null, manuscriptId: number, fileName: string) {
  const [previewUrl, setPreviewUrl] = useState("");
  const [loading, setLoading] = useState<"preview" | "download" | null>(null);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const activeUrls = urls.current;
    return () => {
      controller.current?.abort();
      activeUrls.forEach(url => URL.revokeObjectURL(url));
      activeUrls.clear();
    };
  }, []);
  function closePreview() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      urls.current.delete(previewUrl);
    }
    setPreviewUrl("");
  }
  async function loadPdf(action: "preview" | "download") {
    if (controller.current && !controller.current.signal.aborted) controller.current.abort();
    const request = new AbortController();
    controller.current = request;
    setLoading(action);
    setError("");
    try {
      const blob = await getStudentManuscriptPdf(token, manuscriptId, request.signal);
      if (request.signal.aborted) return;
      if (blob.type !== "application/pdf") throw new Error("The file response is not a PDF. Please try again.");
      const url = URL.createObjectURL(blob);
      urls.current.add(url);
      if (action === "preview") {
        closePreview();
        setPreviewUrl(url);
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
      if (!request.signal.aborted) setError(failure instanceof Error ? failure.message : "Unable to load the PDF.");
    } finally {
      if (!request.signal.aborted) setLoading(null);
    }
  }
  return { previewUrl, loading, error, loadPdf, closePreview };
}
