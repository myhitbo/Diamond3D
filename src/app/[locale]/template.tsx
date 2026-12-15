'use client';

import { useEffect, useState } from 'react';

/** Vrai après le premier affichage : le chargement d'une page n'a pas de transition, seules les navigations internes en ont. */
let navigated = false;

/**
 * Transition entre les pages (styles : `.page-veil` dans `src/app/motion.css`). Next remonte ce gabarit à chaque navigation :
 * un voile noir, traversé d'un filet d'or, se lève sur la nouvelle page. Décoratif (`aria-hidden`), sans effet sur les clics.
 * Absent au premier chargement (rien ne doit retarder la première image) et avec « réduire les animations » (`motion.css`).
 */
export default function Template({ children }: { children: React.ReactNode }) {
  const [veil] = useState(() => navigated);
  useEffect(() => {
    navigated = true;
  }, []);
  return (
    <>
      {veil && <span className="page-veil" aria-hidden="true" />}
      {children}
    </>
  );
}
