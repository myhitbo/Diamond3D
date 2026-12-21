'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MutableRefObject, type PointerEvent, type WheelEvent } from 'react';
import type { Dict } from '@/i18n/dictionaries';
import styles from './PhotoTryOn.module.css';

/**
 * Essayage sur photo (21/12/2026, demande du propriétaire : « créer des rendus 3D sur personne réelle […] ou sur image de main,
 * cou ou autre fournie par le client »). Le bijou 3D du configurateur, dont le fond est transparent, est posé sur une photo
 * choisie par le visiteur ou sur l'image de sa caméra. Tout se passe dans le navigateur : la photo et l'image de la caméra ne
 * sont jamais envoyées au site (politique de confidentialité, section « essayage »). L'image composée s'enregistre sur
 * l'appareil (`compose`).
 *
 * Deux modes de gestes : « Bijou » (les gestes de la 3D : tourner, pincer pour la taille, deux doigts ou clic droit pour le
 * déplacer) et « Photo » (un calque au-dessus de la 3D capte les gestes : glisser pour déplacer la photo, pincer ou molette
 * pour l'agrandir, deux doigts pour la tourner ; curseurs et clavier pour les mêmes réglages).
 */

export type TryOnTexts = Dict['tryOn'];
type Source = { kind: 'photo'; url: string } | { kind: 'camera'; facing: 'user' | 'environment' } | null;
export type PhotoTransform = { x: number; y: number; scale: number; rotate: number };
const IDENTITY: PhotoTransform = { x: 0, y: 0, scale: 1, rotate: 0 };
const SCALE_MIN = 0.5;
const SCALE_MAX = 4;
const clampScale = (s: number) => Math.min(SCALE_MAX, Math.max(SCALE_MIN, s));
/** Rotation ramenée entre −180° et 180°. */
const wrapDeg = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

/** Rendu du bijou à la demande, sur le canevas WebGL (fond transparent) : fourni par l'afficheur (`captureRef` de `Viewer`). */
export type CaptureFn = () => HTMLCanvasElement | null;

/** Transformation CSS de la photo, la même que celle reproduite par `compose`. */
export function photoTransformCss(t: PhotoTransform, mirror: boolean) {
  return `translate(${t.x}px, ${t.y}px) rotate(${t.rotate}deg) scale(${t.scale})${mirror ? ' scaleX(-1)' : ''}`;
}

/**
 * Dessine la photo (couvrant le cadre, comme `object-fit: cover`, puis transformée) et, par-dessus, l'image du bijou. `width`
 * et `height` sont la taille du cadre en pixels CSS ; l'image produite a la définition du canevas 3D.
 */
export function compose(
  out: HTMLCanvasElement,
  media: CanvasImageSource & { width?: number; height?: number },
  mediaSize: { w: number; h: number },
  frame: { width: number; height: number },
  t: PhotoTransform,
  mirror: boolean,
  jewel: HTMLCanvasElement | null,
) {
  const ratio = jewel && jewel.width > 0 ? jewel.width / frame.width : 2;
  out.width = Math.round(frame.width * ratio);
  out.height = Math.round(frame.height * ratio);
  const ctx = out.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#14120e';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.save();
  ctx.scale(ratio, ratio);
  const cover = Math.max(frame.width / mediaSize.w, frame.height / mediaSize.h);
  const dw = mediaSize.w * cover;
  const dh = mediaSize.h * cover;
  ctx.translate(frame.width / 2 + t.x, frame.height / 2 + t.y);
  ctx.rotate((t.rotate * Math.PI) / 180);
  ctx.scale(t.scale * (mirror ? -1 : 1), t.scale);
  ctx.drawImage(media, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
  if (jewel) ctx.drawImage(jewel, 0, 0, out.width, out.height);
}

export function useTryOn() {
  const [active, setActive] = useState(false);
  const [source, setSource] = useState<Source>(null);
  const [mode, setMode] = useState<'jewel' | 'photo'>('jewel');
  const [transform, setTransform] = useState<PhotoTransform>(IDENTITY);
  const [exposure, setExposure] = useState(1);
  const [cameraError, setCameraError] = useState(false);
  const mediaRef = useRef<HTMLImageElement | HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
  }, []);
  // Libère l'adresse de la photo précédente et la caméra quand la source change ou que l'essayage se ferme.
  useEffect(() => () => {
    if (source?.kind === 'photo') URL.revokeObjectURL(source.url);
  }, [source]);
  useEffect(() => stopCamera, [stopCamera]);

  const choosePhoto = useCallback(
    (file: File) => {
      stopCamera();
      setCameraError(false);
      setTransform(IDENTITY);
      setSource({ kind: 'photo', url: URL.createObjectURL(file) });
    },
    [stopCamera],
  );
  const startCamera = useCallback(
    async (facing: 'user' | 'environment') => {
      stopCamera();
      setCameraError(false);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        streamRef.current = stream;
        setTransform(IDENTITY);
        setSource({ kind: 'camera', facing });
      } catch {
        setCameraError(true);
      }
    },
    [stopCamera],
  );
  const close = useCallback(() => {
    stopCamera();
    setSource(null);
    setActive(false);
    setMode('jewel');
    setExposure(1);
    setTransform(IDENTITY);
  }, [stopCamera]);

  return { active, setActive, source, mode, setMode, transform, setTransform, exposure, setExposure, cameraError, choosePhoto, startCamera, close, mediaRef, streamRef };
}
export type TryOn = ReturnType<typeof useTryOn>;

/** Photo ou image de la caméra, sous la 3D (dans le cadre de la scène, avant le canevas). */
export function TryOnBackdrop({ tryOn, alt }: { tryOn: TryOn; alt: string }) {
  const { source, transform, mediaRef, streamRef } = tryOn;
  const videoRef = useCallback(
    (v: HTMLVideoElement | null) => {
      mediaRef.current = v;
      if (v && streamRef.current && v.srcObject !== streamRef.current) {
        v.srcObject = streamRef.current;
        void v.play().catch(() => {});
      }
    },
    [mediaRef, streamRef],
  );
  if (!source) return null;
  const mirror = source.kind === 'camera' && source.facing === 'user';
  return (
    <div className={styles.backdrop} data-testid="tryon-backdrop">
      {source.kind === 'photo' ? (
        // eslint-disable-next-line @next/next/no-img-element -- photo locale du visiteur (adresse blob:), jamais envoyée
        <img
          ref={(img) => {
            mediaRef.current = img;
          }}
          src={source.url}
          alt={alt}
          className={styles.media}
          style={{ transform: photoTransformCss(transform, false) }}
          draggable={false}
        />
      ) : (
        <video key={source.facing} ref={videoRef} className={styles.media} style={{ transform: photoTransformCss(transform, mirror) }} autoPlay muted playsInline aria-label={alt} />
      )}
    </div>
  );
}

/** Calque des gestes sur la photo (mode « Photo »), au-dessus de la 3D. */
export function TryOnGestures({ tryOn, label }: { tryOn: TryOn; label: string }) {
  const { setTransform } = tryOn;
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const map = pointers.current;
    const prev = map.get(e.pointerId);
    if (!prev) return;
    const next = { x: e.clientX, y: e.clientY };
    if (map.size === 1) {
      setTransform((t) => ({ ...t, x: t.x + next.x - prev.x, y: t.y + next.y - prev.y }));
    } else if (map.size === 2) {
      const other = [...map.entries()].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
      const d1 = Math.hypot(next.x - other.x, next.y - other.y);
      const a0 = Math.atan2(prev.y - other.y, prev.x - other.x);
      const a1 = Math.atan2(next.y - other.y, next.x - other.x);
      setTransform((t) => ({
        ...t,
        // Le milieu des deux doigts suit la moitié du déplacement du doigt qui bouge.
        x: t.x + (next.x - prev.x) / 2,
        y: t.y + (next.y - prev.y) / 2,
        scale: d0 > 0 ? clampScale(t.scale * (d1 / d0)) : t.scale,
        rotate: wrapDeg(t.rotate + ((a1 - a0) * 180) / Math.PI),
      }));
    }
    map.set(e.pointerId, next);
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
  };
  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
    setTransform((t) => ({ ...t, scale: clampScale(t.scale * Math.exp(-e.deltaY * 0.0015)) }));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 40 : 10;
    const moves: Partial<Record<string, (t: PhotoTransform) => PhotoTransform>> = {
      ArrowLeft: (t) => ({ ...t, x: t.x - step }),
      ArrowRight: (t) => ({ ...t, x: t.x + step }),
      ArrowUp: (t) => ({ ...t, y: t.y - step }),
      ArrowDown: (t) => ({ ...t, y: t.y + step }),
      '+': (t) => ({ ...t, scale: clampScale(t.scale * 1.1) }),
      '=': (t) => ({ ...t, scale: clampScale(t.scale * 1.1) }),
      '-': (t) => ({ ...t, scale: clampScale(t.scale / 1.1) }),
      '[': (t) => ({ ...t, rotate: wrapDeg(t.rotate - 5) }),
      ']': (t) => ({ ...t, rotate: wrapDeg(t.rotate + 5) }),
      '0': () => IDENTITY,
    };
    const f = moves[e.key];
    if (!f || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    setTransform(f);
  };
  return (
    <div
      className={styles.gestures}
      role="application"
      aria-label={label}
      tabIndex={0}
      data-testid="tryon-gestures"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onWheel={onWheel}
      onKeyDown={onKeyDown}
    />
  );
}

/** Barre de l'essayage (bas de la scène) : source, mode des gestes, réglages, enregistrement, fermeture. */
export function TryOnBar({
  tryOn,
  t,
  captureRef,
  frameRef,
  fileName,
  onClose,
}: {
  onClose?: () => void;
  tryOn: TryOn;
  t: TryOnTexts;
  captureRef: MutableRefObject<CaptureFn | null>;
  frameRef: MutableRefObject<HTMLDivElement | null>;
  fileName: string;
}) {
  const { source, mode, setMode, transform, setTransform, exposure, setExposure, cameraError, choosePhoto, startCamera, close, mediaRef } = tryOn;
  const fileRef = useRef<HTMLInputElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState('');
  // Le cadre de la photo s'arrête au-dessus de la barre (`--tryon-bar-h` sur la scène) : le bijou, centré dans le cadre, n'est
  // jamais caché par elle, et l'image enregistrée est exactement ce qui est visible.
  useEffect(() => {
    const zone = barRef.current?.parentElement;
    const stage = barRef.current?.closest('section');
    if (!zone || !stage) return;
    const ro = new ResizeObserver(() => stage.style.setProperty('--tryon-bar-h', `${zone.offsetHeight}px`));
    ro.observe(zone);
    return () => {
      ro.disconnect();
      stage.style.removeProperty('--tryon-bar-h');
    };
  }, []);
  const canCamera = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

  const save = () => {
    const media = mediaRef.current;
    const frame = frameRef.current;
    if (!media || !frame || !source) return;
    const size =
      media instanceof HTMLVideoElement ? { w: media.videoWidth, h: media.videoHeight } : { w: media.naturalWidth, h: media.naturalHeight };
    if (!size.w || !size.h) return;
    const out = document.createElement('canvas');
    const mirror = source.kind === 'camera' && source.facing === 'user';
    compose(out, media, size, { width: frame.clientWidth, height: frame.clientHeight }, transform, mirror, captureRef.current?.() ?? null);
    out.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        setStatus(t.saved);
      },
      'image/jpeg',
      0.92,
    );
  };

  return (
    <div className={styles.bar} data-testid="tryon-bar" ref={barRef}>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="tryon-file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) choosePhoto(f);
          e.target.value = '';
        }}
      />
      <div className={styles.row}>
        <button type="button" className={styles.button} onClick={() => fileRef.current?.click()}>
          {source?.kind === 'photo' ? t.otherPhoto : t.choosePhoto}
        </button>
        {canCamera && (
          <button
            type="button"
            className={styles.button}
            onClick={() => void startCamera(source?.kind === 'camera' && source.facing === 'environment' ? 'user' : 'environment')}
          >
            {source?.kind === 'camera' ? t.switchCamera : t.camera}
          </button>
        )}
        {source && (
          <div className={styles.segmented} role="group" aria-label={t.moveLabel}>
            <button type="button" className={styles.segment} aria-pressed={mode === 'jewel'} onClick={() => setMode('jewel')}>
              {t.moveJewel}
            </button>
            <button type="button" className={styles.segment} aria-pressed={mode === 'photo'} onClick={() => setMode('photo')}>
              {t.movePhoto}
            </button>
          </div>
        )}
      </div>
      {source && (
        <div className={styles.row}>
          {mode === 'photo' ? (
            <>
              <label className={styles.slider}>
                <span>{t.photoSize}</span>
                <input
                  type="range"
                  min={SCALE_MIN}
                  max={SCALE_MAX}
                  step={0.05}
                  value={transform.scale}
                  onChange={(e) => setTransform((x) => ({ ...x, scale: Number(e.target.value) }))}
                />
              </label>
              <label className={styles.slider}>
                <span>{t.photoRotation}</span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={transform.rotate}
                  onChange={(e) => setTransform((x) => ({ ...x, rotate: Number(e.target.value) }))}
                />
              </label>
            </>
          ) : (
            <label className={styles.slider}>
              <span>{t.light}</span>
              <input type="range" min={0.5} max={1.6} step={0.05} value={exposure} onChange={(e) => setExposure(Number(e.target.value))} />
            </label>
          )}
        </div>
      )}
      <p className={styles.help}>{cameraError ? t.cameraError : !source ? t.intro : mode === 'photo' ? t.photoHint : t.jewelHint}</p>
      <div className={styles.row}>
        {source && (
          <button type="button" className={`${styles.button} ${styles.primary}`} onClick={save} data-testid="tryon-save">
            {t.save}
          </button>
        )}
        <button
          type="button"
          className={styles.button}
          onClick={() => {
            close();
            onClose?.();
          }}
        >
          {t.close}
        </button>
      </div>
      <p className="visually-hidden" role="status">
        {status}
      </p>
      <p className={styles.privacy}>{t.privacy}</p>
    </div>
  );
}
