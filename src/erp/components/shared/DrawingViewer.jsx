import { useEffect, useRef, useState } from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import { Download, ExternalLink, FileQuestion, Loader2, Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { api, openFile } from '@erp/lib/api';
import { Button } from '@erp/components/ui/button';
import { cn } from '@erp/lib/utils';

export const fileUrl = (id) => `/api/v1/files/${id}`;
export const isImage = (f) => /^image\//.test(f?.mimeType || '');
export const isPdf = (f) => f?.mimeType === 'application/pdf';

/** Fetches a protected file through `api()` (so an expired access cookie is refreshed) and exposes a blob URL. */
function useFileBlob(id) {
  const [state, setState] = useState({ url: null, error: null });
  useEffect(() => {
    let cancelled = false; let u;
    setState({ url: null, error: null });
    api(`/files/${id}`, { raw: true }).then((r) => r.blob()).then((b) => { if (cancelled) return; u = URL.createObjectURL(b); setState({ url: u, error: null }); })
      .catch((error) => !cancelled && setState({ url: null, error }));
    return () => { cancelled = true; if (u) URL.revokeObjectURL(u); };
  }, [id]);
  return state;
}

const Spinner = () => <div className="absolute inset-0 grid place-items-center"><Loader2 className="size-6 animate-spin text-muted" /></div>;

/** PDF shown through a same-origin blob URL so the API can keep `frame-ancestors 'none'`. */
function PdfFrame({ file }) {
  const { url, error } = useFileBlob(file._id);
  if (error) return <p className="p-6 text-sm text-danger">Could not load this PDF: {error.message}</p>;
  if (!url) return <Spinner />;
  return <iframe title={file.originalName} src={url} className="h-full w-full bg-white" />;
}

function ImageContent({ file, onLoad }) {
  const { url, error } = useFileBlob(file._id);
  if (error) return <p className="p-6 text-sm text-danger">Could not load this image: {error.message}</p>;
  if (!url) return null;
  return <img src={url} alt={file.originalName} onLoad={onLoad} draggable={false} className="max-w-none select-none" />;
}

/**
 * Drawing viewer: images get zoom / pan / pinch / double-tap zoom; PDFs render in the browser viewer;
 * CAD files (DWG/DXF) can be downloaded. Fullscreen works on every type.
 */
export function DrawingViewer({ file, className, height = 'h-[62vh] min-h-[360px]' }) {
  const box = useRef(null);
  const [full, setFull] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  useEffect(() => setLoaded(false), [file?._id]);
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen?.());

  if (!file) return <div className={cn('grid place-items-center rounded-xl border border-dashed border-line bg-canvas text-sm text-muted', height, className)}>No file in this version</div>;
  const bar = (extra) => (
    <div className="absolute right-3 top-3 z-10 flex gap-1 rounded-xl border border-line bg-white/95 p-1 shadow-[var(--shadow-card)] backdrop-blur">
      {extra}
      <Button size="icon" variant="ghost" aria-label="Download" onClick={() => openFile(`/files/${file._id}?download=1`, { download: true, filename: file.originalName })}><Download /></Button>
      <Button size="icon" variant="ghost" aria-label={full ? 'Exit fullscreen' : 'Fullscreen'} onClick={toggleFull}>{full ? <Minimize2 /> : <Maximize2 />}</Button>
    </div>
  );

  return (
    <div ref={box} className={cn('relative overflow-hidden rounded-xl border border-line bg-[#eef0ec]', full ? 'h-screen rounded-none' : height, className)}>
      {isImage(file) ? (
        <TransformWrapper key={file._id} minScale={0.2} maxScale={8} centerOnInit fitOnInit limitToBounds={false} doubleClick={{ mode: 'toggle', step: 1.2 }} wheel={{ step: 0.15 }}>
          {({ zoomIn, zoomOut, resetTransform }) => (
            <>
              {bar(<>
                <Button size="icon" variant="ghost" aria-label="Zoom in" onClick={() => zoomIn()}><ZoomIn /></Button>
                <Button size="icon" variant="ghost" aria-label="Zoom out" onClick={() => zoomOut()}><ZoomOut /></Button>
                <Button size="icon" variant="ghost" aria-label="Reset view" onClick={() => resetTransform()}><RotateCcw /></Button>
              </>)}
              {!loaded && <Spinner />}
              <TransformComponent wrapperStyle={{ width: '100%', height: '100%' }} wrapperClass="!cursor-grab active:!cursor-grabbing">
                <ImageContent file={file} onLoad={() => setLoaded(true)} />
              </TransformComponent>
              <p className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-white/90 px-2.5 py-1 text-[11px] text-muted">Scroll or pinch to zoom · drag to pan · double-tap to toggle zoom</p>
            </>
          )}
        </TransformWrapper>
      ) : isPdf(file) ? (
        <>{bar(<Button size="icon" variant="ghost" aria-label="Open in new tab" onClick={() => openFile(`/files/${file._id}`)}><ExternalLink /></Button>)}<PdfFrame file={file} /></>
      ) : (
        <>
          {bar(null)}
          <div className="grid h-full place-items-center p-6 text-center">
            <div><FileQuestion className="mx-auto size-10 text-muted" /><p className="mt-3 font-semibold">{file.originalName}</p><p className="mt-1 text-sm text-muted">CAD files (DWG/DXF) can’t be previewed in the browser. Download to open in your CAD software.</p>
              <Button className="mt-4" variant="outline" onClick={() => openFile(`/files/${file._id}?download=1`, { download: true, filename: file.originalName })}><Download /> Download</Button></div>
          </div>
        </>
      )}
    </div>
  );
}

/** Small preview tile for cards. */
export function DrawingThumb({ file, className }) {
  const [err, setErr] = useState(false);
  if (file && isImage(file) && !err) return <img src={fileUrl(file._id)} alt="" loading="lazy" onError={() => setErr(true)} className={cn('h-full w-full object-cover', className)} />;
  return <div className={cn('grid h-full w-full place-items-center bg-[#eef0ec] text-[11px] font-bold uppercase tracking-wider text-muted', className)}>{file ? (isPdf(file) ? 'PDF' : file.originalName.split('.').pop()) : '—'}</div>;
}
