import { useCallback, useEffect, useRef, useState } from "react";
import HTMLFlipBook from "react-pageflip";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import type { PDFDocumentProxy } from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { BookOpen, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Maximize, Minus, Plus } from "lucide-react";

GlobalWorkerOptions.workerSrc = pdfWorker;

const pageCanvases = new WeakMap<PDFDocumentProxy, Map<string, Promise<HTMLCanvasElement>>>();
function renderPdfPage(pdf: PDFDocumentProxy, number: number, width: number) {
  let cache = pageCanvases.get(pdf);
  if (!cache) { cache = new Map(); pageCanvases.set(pdf, cache); }
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const key = `${number}:${width}:${ratio}`;
  const existing = cache.get(key);
  if (existing) { cache.delete(key); cache.set(key, existing); return existing; }
  const pending = pdf.getPage(number).then(page => {
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: width / base.width * ratio });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Canvas rendering is unavailable in this browser.");
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    return page.render({ canvas, canvasContext: context, viewport }).promise.then(() => canvas);
  });
  cache.set(key, pending);
  while (cache.size > 10) cache.delete(cache.keys().next().value!);
  void pending.catch(() => { if (cache?.get(key) === pending) cache.delete(key); });
  return pending;
}

function PdfPage({ pdf, number, width }: { pdf: PDFDocumentProxy; number: number; width: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState("Rendering page…");
  const [height, setHeight] = useState(0);
  useEffect(() => {
    let active = true;
    setStatus("Rendering page…");
    void renderPdfPage(pdf, number, width).then(source => {
      if (!active || !canvasRef.current) return;
      const canvas = canvasRef.current;
      canvas.width = source.width;
      canvas.height = source.height;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${Math.round(source.height * width / source.width)}px`;
      canvas.getContext("2d", { alpha: false })?.drawImage(source, 0, 0);
      setHeight(Math.round(source.height * width / source.width));
      setStatus("");
    }).catch(failure => { if (active) setStatus(failure instanceof Error ? failure.message : "Page unavailable"); });
    return () => { active = false; };
  }, [pdf, number, width]);
  return <div className="flipbook-page" style={{ minHeight: height || undefined }}>
    {status && <span className="flipbook-page-loading">{status}</span>}
    <canvas ref={canvasRef} aria-label={`Manuscript page ${number}`} />
  </div>;
}

export function FlipbookViewer({ file, title, filename }: { file: string; title: string; filename: string }) {
  const rootRef = useRef<HTMLElement>(null);
  const bookRef = useRef<any>(null);
  const [pages, setPages] = useState(0);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [width, setWidth] = useState(390);
  const [scale, setScale] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [focused, setFocused] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const pageWidth = Math.round(width * scale);
  const pageHeight = Math.round(pageWidth * 1.414);
  const lastStart = pages % 2 === 0 ? Math.max(1, pages - 1) : pages;

  useEffect(() => {
    let active = true;
    const task = getDocument({ url: file });
    setPdf(null);
    setPages(0);
    task.promise.then(document => {
      if (active) { setPdf(document); setPages(document.numPages); setPage(1); setError(""); }
    }).catch(failure => { if (active) { setError(failure instanceof Error ? failure.message : "Unable to open this PDF."); setPages(0); } });
    return () => { active = false; void task.destroy(); };
  }, [file]);

  useEffect(() => {
    const onFullscreenChange = () => setFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      const available = entry.contentRect.width - 64;
      const stage = node.querySelector<HTMLElement>(".flipbook-stage");
      const availableHeight = fullscreen ? Math.max(0, (stage?.clientHeight ?? entry.contentRect.height - 100) - 48) : Infinity;
      const heightLimitedWidth = Math.floor(availableHeight / 1.414);
      setWidth(Math.max(180, Math.min(fullscreen ? 760 : 560, Math.floor(available / 2), heightLimitedWidth)));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [fullscreen]);
  useEffect(() => {
    if (!focused) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") { event.preventDefault(); turn("next"); }
      if (event.key === "ArrowLeft") { event.preventDefault(); turn("previous"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const turn = useCallback((direction: "next" | "previous") => {
    if (busy || !bookRef.current || (direction === "next" && page >= lastStart) || (direction === "previous" && page <= 1)) return;
    setBusy(true);
    const flip = bookRef.current.pageFlip();
    if (direction === "next") flip.flipNext(); else flip.flipPrev();
  }, [busy, lastStart, page]);
  const onFlip = (event: { data: number }) => {
    setPage(Math.min(lastStart, Math.floor(event.data / 2) * 2 + 1));
    setBusy(false);
  };
  const onFlipState = (event: { data: string }) => setBusy(event.data === "flipping");
  const jump = (target: number) => {
    if (busy || !bookRef.current) return;
    setBusy(true);
    bookRef.current.pageFlip().flip(Math.max(0, Math.min(pages - 1, target - 1)));
  };
  const toggleFullscreen = async () => {
    if (!rootRef.current) return;
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await rootRef.current.requestFullscreen(); }
    catch { setError("Fullscreen is unavailable in this browser."); }
  };
  const visiblePages = new Set(Array.from({ length: Math.min(pages, 10) }, (_, index) => page - 4 + index).filter(number => number > 0 && number <= pages));
  const renderPages = (pdfDocument: PDFDocumentProxy) => Array.from({ length: pages }, (_, index) => {
    const number = index + 1;
    return <div className="flipbook-sheet" key={number}>{visiblePages.has(number) ? <PdfPage pdf={pdfDocument} number={number} width={pageWidth}/> : <div className="flipbook-empty-page"/>}</div>;
  });

  return <section ref={rootRef} className="flipbook-viewer" aria-label={`Flipbook viewer: ${title}`} tabIndex={0} onFocus={() => setFocused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setFocused(false); }}>
    <header className="flipbook-toolbar"><div className="flipbook-brand"><BookOpen size={17}/><strong title={filename}>{filename}</strong></div><nav className="flipbook-navigation" aria-label="Page navigation">
      <button type="button" aria-label="First page" disabled={!pages || page === 1 || busy} onClick={() => jump(1)}><ChevronFirst/></button>
      <button type="button" aria-label="Previous page" disabled={!pages || page === 1 || busy} onClick={() => turn("previous")}><ChevronLeft/></button>
      <span>{pages ? `Page ${page}–${Math.min(page + 1, pages)} of ${pages}` : "Loading pages…"}</span>
      <button type="button" aria-label="Next page" disabled={!pages || page >= lastStart || busy} onClick={() => turn("next")}><ChevronRight/></button>
      <button type="button" aria-label="Last page" disabled={!pages || page >= lastStart || busy} onClick={() => jump(lastStart)}><ChevronLast/></button>
    </nav><div className="flipbook-tools"><button type="button" aria-label="Zoom out" disabled={scale <= .7} onClick={() => setScale(value => Math.max(.7, +(value - .1).toFixed(1)))}><Minus/></button><span>{Math.round(scale * 100)}%</span><button type="button" aria-label="Zoom in" disabled={scale >= 1.5} onClick={() => setScale(value => Math.min(1.5, +(value + .1).toFixed(1)))}><Plus/></button><button type="button" aria-label="Toggle fullscreen" onClick={() => void toggleFullscreen()}><Maximize/></button></div></header>
    {error && <p className="flipbook-error" role="alert">{error}</p>}
    <div className="flipbook-stage">
      {!pdf && !error && <p className="flipbook-status">Loading manuscript pages…</p>}
      {pdf && pages > 0 && <HTMLFlipBook key={`${file}:${pages}:${pageWidth}:${pageHeight}`} ref={bookRef} width={pageWidth} height={pageHeight} size="fixed" minWidth={180} maxWidth={fullscreen ? 760 : 560} minHeight={250} maxHeight={1100} showCover={false} mobileScrollSupport drawShadow maxShadowOpacity={0.35} flippingTime={520} usePortrait={false} startPage={page - 1} startZIndex={0} autoSize={false} clickEventForward={false} useMouseEvents swipeDistance={20} showPageCorners disableFlipByClick={false} onFlip={onFlip} onChangeState={onFlipState} className="flipbook-book" style={{ margin: "0 auto" }}>
        {renderPages(pdf)}
      </HTMLFlipBook>}
    </div>
    <footer className="flipbook-hint">Drag a page corner, swipe, click either page edge, or press ← / → to turn pages.</footer>
  </section>;
}
