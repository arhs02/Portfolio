import React, { useEffect, useRef, useState } from "react";
import { GlobalWorkerOptions, getDocument } from "pdfjs-dist";

// Minimal single-page PDF renderer with Retina DPR scaling and StrictMode-safe task cancellation
export default function PdfCanvasFallback({ src, height = 0.72 }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    GlobalWorkerOptions.workerSrc = new URL(
      "../../node_modules/pdfjs-dist/build/pdf.worker.mjs",
      import.meta.url,
    ).toString();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let loadingTask = null;
    let renderTask = null;

    async function load() {
      try {
        const container = containerRef.current;
        const canvas = canvasRef.current;
        if (!container || !canvas) return;

        const desiredHeight = Math.max(
          360,
          Math.floor(window.innerHeight * height),
        );
        const desiredWidth = Math.max(container.clientWidth || 480, 280);

        loadingTask = getDocument(src);
        const pdf = await loadingTask.promise;
        if (cancelled) return;

        const page = await pdf.getPage(1);
        if (cancelled) return;

        const viewport = page.getViewport({ scale: 1 });
        const cssScale = Math.min(
          desiredWidth / viewport.width,
          desiredHeight / viewport.height,
        );
        const scaled = page.getViewport({ scale: cssScale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        canvas.width = Math.floor(scaled.width * dpr);
        canvas.height = Math.floor(scaled.height * dpr);
        canvas.style.width = `${Math.floor(scaled.width)}px`;
        canvas.style.height = `${Math.floor(scaled.height)}px`;

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const transform = dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined;
        renderTask = page.render({
          canvasContext: ctx,
          viewport: scaled,
          transform,
        });
        await renderTask.promise;
      } catch (e) {
        if (!cancelled && e?.name !== "RenderingCancelledException") {
          setError(e?.message || "Failed to load PDF");
        }
      }
    }

    load();

    const onResize = () => {
      renderTask?.cancel();
      load();
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelled = true;
      window.removeEventListener("resize", onResize);
      renderTask?.cancel();
      loadingTask?.destroy?.();
    };
  }, [src, height]);

  return (
    <div ref={containerRef} className="flex w-full justify-center py-2">
      {error ? (
        <div className="p-6 text-sm text-stone-500">{error}</div>
      ) : (
        <canvas
          ref={canvasRef}
          className="max-w-full rounded-md bg-white shadow-md"
        />
      )}
    </div>
  );
}
