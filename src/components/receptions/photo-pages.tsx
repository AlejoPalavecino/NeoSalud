"use client";

import { useState } from "react";
import { MAX_PHOTOS, PHOTO_ORIGIN_HINT, PHOTO_ORIGINS } from "@/clinical-engine/receptions";
import { Select } from "@/components/ui/select";
import { ReceptionPhotoExample } from "./photo-example";

// Fotos de la planilla al lado del formulario (docs/17 PED-64). Viven solo en esta ventana del navegador:
// no se guardan ni se envían; el servidor recibe únicamente el origen y la cantidad de hojas.

export type PhotoPage = { url: string } | null;
export const noPhotos = (): PhotoPage[] => Array.from({ length: MAX_PHOTOS }, () => null);
export const releasePhotos = (pages: readonly PhotoPage[]) =>
  pages.forEach((p) => p && URL.revokeObjectURL(p.url));

export function PhotoPages({
  pages,
  origin,
  onPages,
  onOrigin,
}: {
  pages: PhotoPage[];
  origin: string;
  onPages: (pages: PhotoPage[]) => void;
  onOrigin: (origin: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const set = (i: number, page: PhotoPage) => {
    releasePhotos([pages[i]!]);
    onPages(pages.map((p, k) => (k === i ? page : p)));
  };
  return (
    <div>
      <div className="field">
        <label htmlFor="rec-origin">
          ¿De dónde son las fotos? <span className="req">*</span>
        </label>
        <Select className="select" id="rec-origin" value={origin} onChange={(e) => onOrigin(e.target.value)}>
          <option value="">Elegir</option>
          {PHOTO_ORIGINS.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </Select>
        {PHOTO_ORIGIN_HINT[origin] && <span className="field-hint">{PHOTO_ORIGIN_HINT[origin]}</span>}
      </div>
      {pages.map((page, i) => (
        <PhotoSheet
          key={i}
          n={i + 1}
          page={page}
          onPick={(file) => {
            const ok = file.type.startsWith("image/");
            setError(ok ? null : "Elegí una imagen.");
            if (ok) set(i, { url: URL.createObjectURL(file) });
          }}
          onDrop={() => set(i, null)}
        />
      ))}
      {error && (
        <p className="field-hint" role="alert">
          {error}
        </p>
      )}
      {!pages.some(Boolean) && (
        <>
          <p className="field-hint">Ejemplo ficticio:</p>
          <ReceptionPhotoExample />
        </>
      )}
    </div>
  );
}

function PhotoSheet({
  n,
  page,
  onPick,
  onDrop,
}: {
  n: number;
  page: PhotoPage;
  onPick: (file: File) => void;
  onDrop: () => void;
}) {
  const [zoom, setZoom] = useState(false);
  const pick = (label: string, camera: boolean) => (
    <label className="btn btn-secondary btn-sm file-btn">
      {label}
      <input
        type="file"
        accept="image/*"
        capture={camera ? "environment" : undefined}
        aria-label={`${label} de la hoja ${n}`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setZoom(false);
          onPick(file);
        }}
      />
    </label>
  );
  return (
    <div className="rec-page">
      <h3 className="rec-page-title">
        Hoja {n}
        {n > 1 && <span> si la planilla tiene dos</span>}
      </h3>
      <div className="rec-photo-actions">
        {pick(page ? "Repetir foto" : "Tomar foto", true)}
        {pick("Elegir imagen", false)}
        {page && (
          <>
            <button
              className="btn btn-ghost btn-sm"
              type="button"
              aria-pressed={zoom}
              onClick={() => setZoom(!zoom)}
            >
              {zoom ? "Ver entera" : "Ampliar"}
            </button>
            <button className="btn btn-ghost btn-sm" type="button" onClick={onDrop}>
              Quitar
            </button>
          </>
        )}
      </div>
      {page && (
        <div
          className={`rec-photo-view${zoom ? " is-zoom" : ""}`}
          tabIndex={0}
          role="group"
          aria-label={`Foto de la hoja ${n}; ampliada se puede desplazar`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- imagen local del navegador (blob:) */}
          <img src={page.url} alt={`Foto de la hoja ${n}`} />
        </div>
      )}
    </div>
  );
}
