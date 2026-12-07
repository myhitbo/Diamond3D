'use client';

import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { STONE_LOOKS, type StoneLook } from '@/config/colorStones';
import type { Dict } from '@/i18n/dictionaries';
import { GemIcon, ShapeIcon } from './ChoiceIcons';
import styles from './StonePicker.module.css';

/** Une pierre de la bague : sa pièce (clé de la scène) et son numéro dans la pièce. */
/** `touched` : pierre choisie en la touchant sur la bague (la vue du visiteur est gardée), et non par les boutons du bandeau. */
export type StoneRef = { piece: string; stone: number; touched?: boolean };

/**
 * Choix pierre par pierre (6/12, propriétaire : « pouvoir cliquer sur la bague, sélectionner quel diamant changer en émeraude »).
 * On touche une pierre sur la bague (ou on ouvre le choix au clavier, qui commence par la pierre centrale) ; la pierre choisie
 * est cerclée d'or dans la 3D, et ce bandeau, posé en haut de la scène, propose diamant, émeraude, rubis ou saphir. Les flèches
 * passent d'une pierre à la suivante dans l'ordre de la bague.
 */
export default function StonePicker({
  t,
  stones,
  picked,
  lookOf,
  onPick,
  onLook,
  onAllSide,
  onReset,
  onClose,
  radioKeys,
}: {
  t: Dict['stonePicker'];
  /** Toutes les pierres que l'on peut changer, dans l'ordre : la pierre centrale d'abord, puis les petites pierres. */
  stones: (StoneRef & { center: boolean })[];
  picked: StoneRef;
  lookOf: (s: StoneRef) => StoneLook;
  onPick: (s: StoneRef) => void;
  onLook: (look: StoneLook) => void;
  onAllSide: (look: StoneLook) => void;
  onReset: () => void;
  onClose: () => void;
  radioKeys: (e: KeyboardEvent<HTMLElement>) => void;
}) {
  const i = stones.findIndex((s) => s.piece === picked.piece && s.stone === picked.stone);
  const current = stones[i];
  const sides = stones.filter((s) => !s.center);
  const label = current?.center ? t.center : t.side(sides.findIndex((s) => s.piece === picked.piece && s.stone === picked.stone) + 1, sides.length);
  const look = lookOf(picked);
  const go = (step: number) => onPick(stones[(i + step + stones.length) % stones.length]);

  // Hauteur du bandeau, donnée à la scène (`--picker-h`) : le cadre de la 3D s'arrête au-dessus, la bague entière reste visible.
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    const stage = el?.parentElement;
    if (!el || !stage) return;
    const set = () => stage.style.setProperty('--picker-h', `${el.offsetHeight}px`);
    set();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(set);
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      stage.style.removeProperty('--picker-h');
    };
  }, []);

  return (
    <div ref={box} className={`${styles.picker} on-noir`} role="region" aria-label={t.open} data-testid="stone-picker">
      <div className={styles.head}>
        <button type="button" className={styles.step} onClick={() => go(-1)} aria-label={t.previous}>
          ‹
        </button>
        <p className={styles.title} aria-live="polite">
          {label}
        </p>
        <button type="button" className={styles.step} onClick={() => go(1)} aria-label={t.next}>
          ›
        </button>
        <button type="button" className={styles.close} onClick={onClose}>
          {t.close}
        </button>
      </div>
      {sides.length > 0 && sides.length < stones.length && (
        <div className={styles.scope} role="group" aria-label={t.scope}>
          <button type="button" className={styles.scopeButton} aria-pressed={!!current?.center} onClick={() => current?.center || onPick(stones[0])}>
            {t.center}
          </button>
          <button type="button" className={styles.scopeButton} aria-pressed={!current?.center} onClick={() => current?.center && onPick(sides[0])}>
            {t.sides(sides.length)}
          </button>
        </div>
      )}
      <div className={styles.looks} role="radiogroup" aria-label={`${t.lookLabel} – ${label}`} onKeyDown={radioKeys}>
        {STONE_LOOKS.map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={look === l}
            tabIndex={look === l ? 0 : -1}
            className={styles.look}
            onClick={() => onLook(l)}
          >
            {l === 'diamond' ? <ShapeIcon shape="round" className={styles.icon} /> : <GemIcon stone={l} className={styles.icon} />}
            <span>{t.looks[l]}</span>
          </button>
        ))}
      </div>
      <div className={styles.more}>
        {!current?.center && sides.length > 1 && (
          <button type="button" className={styles.text} onClick={() => onAllSide(look)}>
            {t.allSide} : {t.looks[look].toLowerCase()}
          </button>
        )}
        <button type="button" className={styles.text} onClick={onReset}>
          {t.reset}
        </button>
      </div>
      <p className={styles.note}>{t.note}</p>
    </div>
  );
}
