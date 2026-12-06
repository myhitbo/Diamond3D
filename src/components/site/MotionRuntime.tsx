'use client';

import { useEffect } from 'react';

/**
 * Animations du site, sans bibliothèque (styles : `src/app/motion.css`).
 *
 * - Apparition au défilement : un élément `data-reveal` (ou les enfants d'un `data-stagger`) est masqué tant qu'il n'est pas
 *   entré dans l'écran, puis découvert une fois (`data-revealed`). Jamais par l'opacité d'un texte : par découpe (`clip-path`) et
 *   léger glissement, pour que les contrôles de contraste lisent toujours la vraie couleur.
 * - Profondeur : un élément `data-parallax="0.12"` glisse plus lentement que la page (`--parallax`, en px) et son parent reçoit
 *   l'avancement de sa sortie de l'écran (`--progress`, de 0 à 1) ; un élément
 *   `data-tilt` s'incline de quelques degrés vers le pointeur (souris seulement, `--tilt-x`, `--tilt-y`).
 *
 * Tout part de `html[data-motion]`, posé ici après l'hydratation : sans JavaScript, la page reste entière et immobile ; avec « réduire les animations », version douce (`data-motion="soft"`). Ce qui est déjà à l'écran à ce moment est marqué découvert avant que le
 * masque n'existe : rien ne clignote au chargement. Attributs, pas classes : React ne les connaît pas et ne les efface pas.
 * Les éléments ajoutés par une navigation interne sont pris en charge par un MutationObserver (ils entrent alors en scène).
 */
export default function MotionRuntime() {
  useEffect(() => {
    const root = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    // « Réduire les animations » (Android : « Supprimer les animations », souvent activé avec l'économiseur de batterie) : on garde
    // une version douce, sans déplacement (`data-motion="soft"` : découpe et fondus seulement, ni profondeur ni inclinaison).
    const soft = reduce.matches;

    const SELECTOR = '[data-reveal], [data-stagger]';
    const seen = new WeakSet<Element>();
    // Éléments encore masqués. Pas d'IntersectionObserver : il tient compte du `clip-path` de l'élément observé, et un élément
    // entièrement découpé ne « croise » jamais l'écran. La position est lue à chaque défilement (une fois par image au plus).
    const pending = new Set<Element>();

    const inView = (el: Element, margin = 0) => {
      const r = el.getBoundingClientRect();
      // Une image qui « s'allume » (`data-reveal="light"`) attend d'être assez à l'écran pour qu'on voie la lumière arriver.
      const need = el.getAttribute('data-reveal') === 'light' ? Math.min(r.height, window.innerHeight) * 0.4 : 0;
      return r.top < window.innerHeight * (1 - margin) - need && r.bottom > 0;
    };

    const prepare = (el: Element, initial: boolean) => {
      if (seen.has(el)) return;
      seen.add(el);
      if (el.hasAttribute('data-stagger')) {
        Array.from(el.children).forEach((child, i) => (child as HTMLElement).style.setProperty('--i', String(i)));
      }
      // Au premier passage, ce qui est déjà visible reste visible (aucun masque posé puis retiré).
      if (initial && inView(el)) {
        el.setAttribute('data-revealed', '');
        el.setAttribute('data-settled', '');
      } else pending.add(el);
    };

    // Une fois découvert, l'élément perd toute découpe (`data-settled`) : une découpe, même plus grande que lui, rognerait une
    // ombre au survol, et le routeur de Next ne « voit » pas un lien découpé (il ne préparerait pas sa page).
    const timers = new Set<number>();
    const reveal = (el: Element) => {
      el.setAttribute('data-revealed', '');
      const staggered = el.hasAttribute('data-stagger') ? el.children.length : 1;
      const t = window.setTimeout(() => {
        timers.delete(t);
        el.setAttribute('data-settled', '');
      }, 2400 + staggered * 110);
      timers.add(t);
    };

    const revealVisible = () => {
      pending.forEach((el) => {
        if (!el.isConnected) pending.delete(el);
        else if (inView(el, 0.08)) {
          reveal(el);
          pending.delete(el);
        }
      });
    };

    const scan = (node: ParentNode, initial: boolean) => {
      if (node instanceof Element && node.matches(SELECTOR)) prepare(node, initial);
      node.querySelectorAll(SELECTOR).forEach((el) => prepare(el, initial));
    };

    scan(document, true);
    root.setAttribute('data-motion', soft ? 'soft' : '');

    const mo = new MutationObserver((records) => {
      for (const r of records) r.addedNodes.forEach((n) => n instanceof Element && scan(n, false));
      // Laisse le navigateur peindre l'état masqué, puis découvre ce qui est à l'écran : la nouvelle page entre en scène.
      requestAnimationFrame(() => requestAnimationFrame(revealVisible));
    });
    mo.observe(document.body, { childList: true, subtree: true });

    // ---------- Profondeur : défilement et pointeur, une écriture par image au plus ----------
    let frame = 0;
    const update = () => {
      frame = 0;
      revealVisible();
      const vh = window.innerHeight;
      if (root.getAttribute('data-motion') === 'soft') return;
      document.querySelectorAll<HTMLElement>('[data-parallax]').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) return;
        const speed = Number(el.dataset.parallax) || 0.1;
        // Décalage nul quand le centre de l'élément est au centre de l'écran.
        const offset = (r.top + r.height / 2 - vh / 2) * speed;
        el.style.setProperty('--parallax', `${offset.toFixed(1)}px`);
        // Avancement de la sortie (0 tant que l'élément n'a pas passé le milieu de l'écran, 1 quand il le quitte), posé sur le
        // parent pour que les éléments voisins (halo) le lisent aussi.
        const progress = Math.min(1, Math.max(0, (vh / 2 - (r.top + r.height / 2)) / (vh * 0.6)));
        el.parentElement?.style.setProperty('--progress', progress.toFixed(3));
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener('scroll', schedule, { passive: true });
    // En version douce, `update` ne sert qu'à découvrir les éléments : la profondeur n'est pas écrite.
    window.addEventListener('resize', schedule);
    schedule();

    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    const onPointer = (ev: PointerEvent) => {
      if (!fine.matches || ev.pointerType !== 'mouse' || root.getAttribute('data-motion') === 'soft') return;
      document.querySelectorAll<HTMLElement>('[data-tilt]').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) return;
        const x = Math.max(-1, Math.min(1, (ev.clientX - (r.left + r.width / 2)) / (r.width / 2 + 200)));
        const y = Math.max(-1, Math.min(1, (ev.clientY - (r.top + r.height / 2)) / (r.height / 2 + 200)));
        el.style.setProperty('--tilt-x', x.toFixed(3));
        el.style.setProperty('--tilt-y', y.toFixed(3));
      });
    };
    window.addEventListener('pointermove', onPointer, { passive: true });

    // Réglage changé en cours de visite : on passe de l'une à l'autre version.
    const onReduce = () => {
      root.setAttribute('data-motion', reduce.matches ? 'soft' : '');
      if (reduce.matches) document.querySelectorAll<HTMLElement>('[data-parallax], [data-tilt]').forEach((el) => el.removeAttribute('style'));
    };
    reduce.addEventListener('change', onReduce);

    return () => {
      mo.disconnect();
      timers.forEach((t) => clearTimeout(t));
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('pointermove', onPointer);
      reduce.removeEventListener('change', onReduce);
      root.removeAttribute('data-motion');
    };
  }, []);
  return null;
}
