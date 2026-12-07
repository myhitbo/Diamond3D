'use client';

import { useSyncExternalStore } from 'react';
import type { Locale } from '@/lib/configurator/schema';

/*
 * Bouton « palette » de l'en-tête : noir et or (par défaut) ou palette claire. Le choix est posé sur <html data-palette>, qui
 * survit aux navigations internes ; rien n'est enregistré dans le navigateur (la politique de confidentialité l'affirme) :
 * un rechargement revient au noir et or.
 */
const LABELS: Record<Locale, { light: string; dark: string }> = {
  fr: { light: 'Passer à la palette claire', dark: 'Passer à la palette noir et or' },
  en: { light: 'Switch to the light palette', dark: 'Switch to the black and gold palette' },
  he: { light: 'מעבר לגרסה הבהירה', dark: 'מעבר לגרסת השחור והזהב' },
};

const isLight = () => document.documentElement.getAttribute('data-palette') === 'claire';

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-palette'] });
  return () => observer.disconnect();
}

export default function PaletteSwitch({ locale }: { locale: Locale }) {
  const light = useSyncExternalStore(subscribe, isLight, () => false);

  const toggle = () => {
    if (light) document.documentElement.removeAttribute('data-palette');
    else document.documentElement.setAttribute('data-palette', 'claire');
  };

  const label = light ? LABELS[locale].dark : LABELS[locale].light;
  return (
    <button type="button" className="palette-switch" onClick={toggle} aria-label={label} title={label}>
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
        <circle cx="10" cy="10" r="8.25" fill="none" stroke="currentColor" strokeWidth="1.2" />
        <path d="M10 1.75a8.25 8.25 0 0 1 0 16.5z" fill="currentColor" />
      </svg>
    </button>
  );
}
