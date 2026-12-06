import { expect, test, type Page } from '@playwright/test';
import { firstFrameAgainstRest } from './first-frame';

const URL = '/fr/configurateur/ring-001?debug=1';

async function ready(page: Page) {
  await page.waitForFunction(() => window.__jr?.ready === true, null, { timeout: 60_000 });
}

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
}

test('charge le modèle et affiche les deux bagues sans erreur', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(URL);
  await ready(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ensemble marquise');
  expect(await page.evaluate(() => window.__jr!.visibleNodes())).toHaveLength(8);
  await expect(page.getByRole('status')).toHaveCount(0); // indicateur de chargement retiré
  expect(errors).toEqual([]);
});

test('image fixe pendant le chargement de la 3D, retirée dès que la scène est prête', async ({ page }) => {
  // Modèle 3D retenu : l'image fixe, dans le métal de l'adresse, tient la place de la scène.
  let release: () => void = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/*.glb', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/fr/configurateur/ring-001?debug=1&metal=white-gold-18k');
  const poster = page.getByTestId('poster');
  await expect(poster).toHaveAttribute('src', '/images/affiches/ring-001-white-gold-18k.webp');
  await expect(poster).toHaveAttribute('alt', '');
  await expect(page.getByRole('status')).toBeVisible();
  release();
  await ready(page);
  await expect(poster).toHaveCount(0);
  // Après le chargement, un changement de métal ne la fait pas revenir (aucune image téléchargée pour rien).
  await page.getByRole('radio', { name: /^Or jaune/ }).first().click();
  await expect(poster).toHaveCount(0);
});

// Jusqu'au 6/12, la couleur du métal et l'ombre étaient posées par des effets ordinaires, passés après la première image : la
// bague s'ouvrait en métal blanc, et depuis le 4/12 sur un grand carré blanc opaque (le plan de l'ombre, sans son matériau).
// Les effets sont maintenant des effets de mise en page (`Viewer.tsx`, `ContactShadow.tsx`).
for (const [name, url] of [
  ['or rose 18 carats', '/fr/configurateur/ring-001?debug=1&metal=rose-gold-18k'],
  ['solitaire cœur', '/fr/configurateur/ring-003?debug=1'],
  ['rendu simplifié', '/fr/configurateur/ring-001?debug=1&quality=low&metal=yellow-gold-18k'],
] as const) {
  test(`la première image 3D est déjà la bonne : métal dans sa couleur, ombre calculée (${name})`, async ({ page }) => {
    const frame = await firstFrameAgainstRest(page, url);
    // La bague est bien dans cette première image (elle couvre une part visible du canevas)…
    expect(frame.drawn).toBeGreaterThan(0.03);
    // … et c'est déjà l'image définitive : avec le métal blanc, près d'un pixel sur dix changeait ; avec le carré blanc, sept sur dix.
    expect(frame.changed, `part des pixels qui changent après la première image (écart le plus grand : ${frame.largest})`).toBeLessThan(0.002);
    if (url.includes('rose-gold-18k')) expect(await page.evaluate(() => window.__jr!.metalColor())).toBe('#eebba0'); // le métal de l'adresse
  });
}

test("pas d'image fixe pour une autre composition que celle par défaut", async ({ page }) => {
  await page.route('**/*.glb', (route) => route.abort());
  await page.goto('/fr/configurateur/ring-001?composition=solitaire');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByTestId('poster')).toHaveCount(0);
});

test('le changement de métal modifie le matériau, pas la géométrie', async ({ page }) => {
  await page.goto(URL);
  await ready(page);
  const nodesBefore = await page.evaluate(() => window.__jr!.visibleNodes());
  expect(await page.evaluate(() => window.__jr!.metalColor())).toBe('#e9c98e'); // or jaune 14 carats, métal par défaut (atelier, 16/11)
  await page.getByRole('radio', { name: 'Or rose', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__jr!.metalColor())).toBe('#eab39a');
  await expect(page.getByRole('radio', { name: 'Or rose', exact: true })).toHaveAttribute('aria-checked', 'true');
  // Passage en 18 carats : même couleur choisie, autre titre.
  await page.getByRole('radiogroup', { name: 'Titre de l’or' }).getByRole('radio', { name: '18 carats' }).click();
  await expect.poll(() => page.evaluate(() => window.__jr!.metalColor())).toBe('#eebba0');
  await expect(page.getByText('Or rose 18 carats').first()).toBeVisible();
  expect(await page.evaluate(() => window.__jr!.visibleNodes())).toEqual(nodesBefore);
  // Le platine n'a pas de titre d'or.
  await page.getByRole('radio', { name: 'Platine', exact: true }).click();
  await expect(page.getByRole('radiogroup', { name: 'Titre de l’or' })).toHaveCount(0);
});

test('poids à ± 5 %, délai de fabrication et libellé « synthétique »', async ({ page }) => {
  await page.goto(URL);
  await expect(page.getByText(/≈ \d+,\d g \(± 5 %\)/)).toBeVisible();
  await expect(page.getByText('14 jours ouvrés', { exact: true })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Synthétique' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Laboratoire' })).toHaveCount(0);
});

test('la composition change réellement les pièces 3D affichées', async ({ page }) => {
  await page.goto(URL);
  await ready(page);
  await page.getByRole('radio', { name: 'Alliance' }).click();
  await expect.poll(() => page.evaluate(() => window.__jr!.visibleNodes())).toEqual(['B__gem_side', 'B__metal_settings_side', 'B__metal_shank']);
  await expect(page.getByText('Pierre centrale', { exact: true })).toHaveCount(0);
  await page.getByRole('radio', { name: 'Solitaire' }).click();
  await expect.poll(() => page.evaluate(() => window.__jr!.visibleNodes().every((n) => n.startsWith('A__')))).toBe(true);
  await expect(page.getByText('Pierre centrale', { exact: true })).toBeVisible();
});

test('affiche « sur devis » et aucun montant', async ({ page }) => {
  await page.goto(URL);
  await expect(page.getByText('Sur devis', { exact: true })).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/[€$₪]|\bEUR\b|\bILS\b|\bUSD\b/);
  await expect(page.getByRole('button', { name: 'Demander un devis' })).toBeEnabled();
});

test('les formes non modélisées sont proposées « sur demande » et pré-remplissent le devis', async ({ page }) => {
  await page.goto(URL);
  const stoneGroup = page.getByRole('radiogroup', { name: 'Pierre centrale' });
  await expect(stoneGroup.getByRole('radio')).toHaveCount(1);
  const others = page.getByRole('group', { name: 'Autres formes' });
  await expect(others.getByRole('button')).toHaveCount(5);
  await others.getByRole('button', { name: /Ovale/ }).click();
  await expect(page.getByRole('heading', { name: 'Demande de devis' })).toBeVisible();
  await expect(page.getByLabel('Message')).toHaveValue('Je souhaite ce bijou avec une pierre centrale de forme : Ovale.');
  // Une autre forme remplace la proposition tant que la personne n'a rien écrit elle-même…
  await others.getByRole('button', { name: /Poire/ }).click();
  await expect(page.getByLabel('Message')).toHaveValue('Je souhaite ce bijou avec une pierre centrale de forme : Poire.');
  // … mais n'écrase jamais son propre texte.
  await page.getByLabel('Message').fill('Mon texte');
  await others.getByRole('button', { name: /Ronde/ }).click();
  await expect(page.getByLabel('Message')).toHaveValue('Mon texte');
  // La 3D ne change pas : la pierre affichée reste la marquise.
  await expect(stoneGroup.getByRole('radio', { name: /Marquise/ })).toHaveAttribute('aria-checked', 'true');
});

test('les pierres de couleur sont proposées « sur demande » et pré-remplissent le devis', async ({ page }) => {
  await page.goto(URL);
  const stones = page.getByRole('group', { name: 'Autres pierres' });
  await expect(stones.getByRole('button')).toHaveCount(4);
  await stones.getByRole('button', { name: /Émeraude/ }).click();
  await expect(page.getByRole('heading', { name: 'Demande de devis' })).toBeVisible();
  const message = page.getByLabel('Message');
  await expect(message).toHaveValue('Je souhaite ce bijou avec une émeraude naturelle en pierre centrale.');
  // Forme et pierre se cumulent ; au clavier comme à la souris.
  await page.getByRole('group', { name: 'Autres formes' }).getByRole('button', { name: /Ovale/ }).focus();
  await page.keyboard.press('Enter');
  await expect(message).toHaveValue('Je souhaite ce bijou avec une émeraude naturelle en pierre centrale, de forme : Ovale.');
  // Origine « synthétique » : l'émeraude reste naturelle, le message le dit des diamants.
  await page.getByRole('radio', { name: 'Synthétique' }).click();
  await expect(message).toHaveValue(
    'Je souhaite ce bijou avec une émeraude naturelle en pierre centrale, de forme : Ovale. Les autres pierres restent des diamants synthétiques.',
  );
  await stones.getByRole('button', { name: /Diamant de couleur/ }).focus();
  await page.keyboard.press('Space');
  await expect(message).toHaveValue('Je souhaite ce bijou avec un diamant de couleur en pierre centrale, de forme : Ovale.');
  // La 3D ne change pas.
  await expect(page.getByRole('radiogroup', { name: 'Pierre centrale' }).getByRole('radio', { name: /Marquise/ })).toHaveAttribute('aria-checked', 'true');
  // Fermer le devis efface les demandes.
  await page.getByRole('button', { name: 'Annuler' }).click();
  await stones.getByRole('button', { name: /Rubis/ }).click();
  await expect(message).toHaveValue('Je souhaite ce bijou avec un rubis naturel en pierre centrale. Les autres pierres restent des diamants synthétiques.');
});

test('le message proposé suit l’origine et la composition sans déplacer la page ; seul un bouton « sur demande » la fait défiler', async ({ page }) => {
  // Défilement instantané : la position se lit sans attendre la fin d'une animation.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(URL);
  await page.getByRole('group', { name: 'Autres pierres' }).getByRole('button', { name: /Émeraude/ }).click();
  const message = page.getByLabel('Message');
  await expect(message).toHaveValue('Je souhaite ce bijou avec une émeraude naturelle en pierre centrale.');
  const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const scrollY = () => page.evaluate(() => window.scrollY);

  // Souris : l'origine change le message, la page ne bouge pas.
  const labGrown = page.getByRole('radio', { name: 'Synthétique' });
  await labGrown.scrollIntoViewIfNeeded();
  let before = await scrollY();
  await labGrown.click();
  await expect(message).toHaveValue('Je souhaite ce bijou avec une émeraude naturelle en pierre centrale. Les autres pierres restent des diamants synthétiques.');
  await frames();
  expect(await scrollY()).toBe(before);
  await expect(labGrown).toBeInViewport();
  // Clavier : les flèches du groupe changent l'origine, le choix qui a le focus reste à l'écran.
  before = await scrollY();
  await page.keyboard.press('ArrowLeft');
  const natural = page.getByRole('radio', { name: 'Naturel' });
  await expect(natural).toBeFocused();
  await expect(message).toHaveValue('Je souhaite ce bijou avec une émeraude naturelle en pierre centrale.');
  await frames();
  expect(await scrollY()).toBe(before);
  await expect(natural).toBeInViewport();

  // Alliance seule (pas de pierre centrale) : la proposition, non retouchée, disparaît ; elle revient avec la pierre centrale.
  const band = page.getByRole('radio', { name: 'Alliance' });
  await band.scrollIntoViewIfNeeded();
  before = await scrollY();
  await band.click();
  await expect(message).toHaveValue('');
  await frames();
  expect(await scrollY()).toBe(before);
  await page.getByRole('radio', { name: 'Ensemble', exact: true }).click();
  await expect(message).toHaveValue('Je souhaite ce bijou avec une émeraude naturelle en pierre centrale.');

  // Demande explicite : le formulaire, déjà ouvert, revient à l'écran.
  await page.getByRole('group', { name: 'Autres formes' }).getByRole('button', { name: /Ovale/ }).click();
  await expect(message).toHaveValue('Je souhaite ce bijou avec une émeraude naturelle en pierre centrale, de forme : Ovale.');
  await expect(page.getByRole('heading', { name: 'Demande de devis' })).toBeInViewport();
});

test('pierres sur demande en hébreu', async ({ page }) => {
  await page.goto('/he/configurator/ring-001');
  const stones = page.getByRole('group', { name: 'אבנים אחרות' });
  await expect(stones.getByRole('button')).toHaveCount(4);
  await stones.getByRole('button', { name: /אזמרגד/ }).click();
  await expect(page.getByRole('heading', { name: 'בקשת הצעת מחיר' })).toBeVisible();
  await expect(page.getByLabel('הודעה')).toHaveValue('אני מעוניין/ת בתכשיט זה עם אזמרגד טבעי כאבן מרכזית.');
});

test('en-tête : aucun lien sur deux lignes', async ({ page }) => {
  for (const locale of ['fr', 'en', 'he']) {
    await page.goto(`/${locale}/configurateur/ring-001`);
    // Tablette et téléphone : menu replié derrière le bouton « Menu » (élément details).
    const menu = page.locator('.site-header details.menu');
    if (await menu.isVisible()) {
      await menu.locator('summary').click();
      await expect(menu).toHaveAttribute('open', '');
    }
    const links = page.locator('.site-header nav a:visible');
    // Configurateur, bijou de famille, guides (sauf en hébreu), CGV, FAQ, puis les trois langues.
    expect(await links.count(), locale).toBe(locale === 'he' ? 7 : 8);
    // Une seule ligne par lien : hauteur du texte inférieure à 1,6 fois la taille de la police.
    const lines = await links.evaluateAll((els) =>
      els.map((e) => {
        const cs = getComputedStyle(e);
        const text = e.getBoundingClientRect().height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - parseFloat(cs.borderBottomWidth);
        return { name: e.textContent, ratio: text / parseFloat(cs.fontSize) };
      }),
    );
    for (const l of lines) expect(l.ratio, `${locale} ${l.name}`).toBeLessThan(1.6);
    // Nom accessible = texte affiché (WCAG 2.5.3).
    await expect(links.first()).toHaveAccessibleName(/^(Configurateur|Configurator|עיצוב תכשיט)$/);
  }
});

test('le poids de la pierre centrale est affiché, autres tailles sur demande', async ({ page }) => {
  await page.goto(URL);
  // Poids réel donné par l'atelier (réponse transmise le 1/12) : une fourchette, sans la mention « à confirmer ».
  await expect(page.getByTestId('center-carat')).toHaveText('≈ 0,18–0,20 ct');
  await expect(page.getByText(/Autre taille de pierre : sur demande/)).toBeVisible();
  // La composition « Alliance » n'a pas de pierre centrale : rien à afficher.
  await page.getByRole('radio', { name: 'Alliance' }).click();
  await expect(page.getByTestId('center-carat')).toHaveCount(0);
});

test('réinitialiser revient à la configuration initiale', async ({ page }) => {
  await page.goto(URL);
  await ready(page);
  await page.getByRole('radio', { name: 'Platine', exact: true }).click();
  await page.getByRole('radio', { name: 'Solitaire' }).click();
  await page.getByRole('button', { name: 'Réinitialiser' }).click();
  await expect.poll(() => page.evaluate(() => window.__jr!.metalColor())).toBe('#e9c98e');
  expect(await page.evaluate(() => window.__jr!.visibleNodes())).toHaveLength(8);
});

test('les vues prédéfinies déplacent la caméra', async ({ page }) => {
  await page.goto(URL);
  await ready(page);
  const shot = async () => (await page.locator('canvas').screenshot()).toString('base64');
  const before = await shot();
  await page.getByRole('button', { name: 'Dessus' }).click();
  await expect(page.getByRole('button', { name: 'Dessus' })).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(1500);
  expect(await shot()).not.toBe(before);
});

test('version anglaise', async ({ page }) => {
  await page.goto('/en/configurateur/ring-001');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Marquise set');
  await expect(page.getByText('On request', { exact: true })).toBeVisible();
});

test('erreur de chargement : message et bouton « Réessayer »', async ({ page }) => {
  await page.route('**/models/ring-001/ring-001.glb', (r) => r.fulfill({ status: 500, body: 'erreur' }));
  await page.goto(URL);
  const alert = page.getByRole('alert').filter({ hasText: 'Le modèle 3D n’a pas pu être chargé.' });
  await expect(alert).toBeVisible();
  await page.unroute('**/models/ring-001/ring-001.glb');
  await page.getByRole('button', { name: 'Réessayer' }).click();
  await ready(page);
  await expect(alert).toHaveCount(0);
});

test('pas de défilement horizontal', async ({ page }) => {
  await page.goto(URL);
  await ready(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('page 404 pour un modèle inconnu', async ({ page }) => {
  const res = await page.goto('/fr/configurateur/inexistant');
  expect(res?.status()).toBe(404);
});

test.describe('lien partagé : la configuration dans l’adresse', () => {
  test('une adresse avec configuration rouvre les mêmes choix ; une valeur inconnue est ignorée', async ({ page }) => {
    await page.goto('/fr/configurateur/ring-001?debug=1&composition=solitaire&metal=platinum-950&origin=lab-grown&stone-center=inconnue');
    await ready(page);
    await expect(page.getByRole('radio', { name: 'Solitaire' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('radio', { name: 'Platine', exact: true })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('radio', { name: 'Synthétique' })).toHaveAttribute('aria-checked', 'true');
    await expect.poll(() => page.evaluate(() => window.__jr!.visibleNodes().every((n) => n.startsWith('A__')))).toBe(true);
    // L'adresse est réécrite avec la variante valide, et garde `debug`.
    await expect.poll(() => new globalThis.URL(page.url()).searchParams.get('stone-center')).toBe('marquise-6x3');
    expect(new globalThis.URL(page.url()).searchParams.get('debug')).toBe('1');
  });

  test('l’adresse suit les choix, sans nouvelle entrée d’historique', async ({ page }) => {
    await page.goto(URL);
    await ready(page);
    // Arrivée sans configuration : l'adresse reste nue.
    expect(new globalThis.URL(page.url()).searchParams.has('metal')).toBe(false);
    const historyLength = await page.evaluate(() => history.length);
    await page.getByRole('radio', { name: 'Or rose', exact: true }).click();
    await expect.poll(() => new globalThis.URL(page.url()).searchParams.get('metal')).toBe('rose-gold-14k'); // titre par défaut : 14 k (atelier, 16/11)
    await page.getByRole('radio', { name: 'Alliance' }).click();
    await expect.poll(() => new globalThis.URL(page.url()).searchParams.get('composition')).toBe('band');
    expect(await page.evaluate(() => history.length)).toBe(historyLength);
    // Rechargement : mêmes choix.
    await page.reload();
    await ready(page);
    await expect(page.getByRole('radio', { name: 'Alliance' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('radio', { name: 'Or rose', exact: true })).toHaveAttribute('aria-checked', 'true');
    // Réinitialiser remet aussi l'adresse aux choix par défaut.
    await page.getByRole('button', { name: 'Réinitialiser' }).click();
    await expect.poll(() => new globalThis.URL(page.url()).searchParams.get('composition')).toBe('set');
  });

  test('l’adresse tient : ni métal par défaut à l’arrivée, ni retour en arrière quand le routeur de Next se met à jour', async ({ page }) => {
    // Chaque écriture de l'adresse est relevée, pour voir aussi celles qui ne durent qu'un instant.
    await page.addInitScript(() => {
      const w = window as unknown as { __urls: string[] };
      w.__urls = [];
      for (const name of ['pushState', 'replaceState'] as const) {
        const original = history[name].bind(history);
        history[name] = (data: unknown, unused: string, url?: string | URL | null) => {
          if (url) w.__urls.push(String(url));
          return original(data, unused, url);
        };
      }
    });
    const serverCalls: string[] = [];
    let pendingCalls = 0;
    page.on('request', (r) => {
      if (!r.url().includes('_rsc=')) return;
      serverCalls.push(r.url());
      pendingCalls += 1;
    });
    const callDone = (r: { url(): string }) => {
      if (r.url().includes('_rsc=')) pendingCalls -= 1;
    };
    page.on('requestfinished', callDone);
    page.on('requestfailed', callDone);
    /**
     * Le routeur a fini : aucune demande en cours, et aucune nouvelle depuis une seconde. Après une mise à jour, il attend la
     * réponse du serveur puis relance, en deux vagues, le préchargement des liens visibles (dont celui du configurateur) : avec
     * un serveur lent, ces demandes partaient après le délai fixe de 1,5 s et le test les attribuait au choix du visiteur
     * (échec « mobile » en intégration continue le 6/12/2026 ; reproduit en retardant la réponse de 1,4 s, même sans aucun clic).
     * Au bout de 20 s, le test continue : c'est alors la vérification suivante qui tranche.
     */
    const routerQuiet = async () => {
      const giveUp = Date.now() + 20_000;
      for (let calm = 0, seen = serverCalls.length; calm < 10 && Date.now() < giveUp; ) {
        await page.waitForTimeout(100);
        if (pendingCalls <= 0 && serverCalls.length === seen) calm += 1;
        else [calm, seen] = [0, serverCalls.length];
      }
    };
    const config = () => {
      const q = new globalThis.URL(page.url()).searchParams;
      return [q.get('metal'), q.get('composition'), q.get('origin'), q.get('stone-center')].join(' ');
    };
    // La mise à jour du routeur : `refresh()` en provoque une, comme le fait la fin tardive d'une navigation interne.
    const routerUpdate = async () => {
      const exposed = await page.evaluate(() => typeof (window as unknown as { next?: { router?: { refresh?: () => void } } }).next?.router?.refresh === 'function');
      test.skip(!exposed, 'Next n’expose pas son routeur dans cette version : la mise à jour ne peut pas être provoquée.');
      await page.evaluate(() => (window as unknown as { next: { router: { refresh: () => void } } }).next.router.refresh());
      await page.waitForTimeout(1500);
      await routerQuiet();
    };

    // 1. Arrivée par un lien interne (navigation sans rechargement), avec le seul métal dans l'adresse.
    await page.goto('/fr/versions/a');
    await page.getByRole('button', { name: 'Métal suivant' }).click();
    await page.getByRole('main').getByRole('link', { name: 'Configurer une bague' }).first().click();
    await expect(page.getByRole('radio', { name: 'Or blanc' })).toHaveAttribute('aria-checked', 'true', { timeout: 30_000 });
    await expect.poll(config, { timeout: 15_000 }).toBe('white-gold-18k set natural marquise-6x3');
    // Aucune écriture, même passagère, n'a mis le métal par défaut dans l'adresse.
    expect((await page.evaluate(() => (window as unknown as { __urls: string[] }).__urls)).filter((u) => u.includes('yellow-gold'))).toEqual([]);
    await routerUpdate();
    expect(config()).toBe('white-gold-18k set natural marquise-6x3');

    // 2. Un choix du visiteur : l'adresse le suit sans rien demander au serveur, et le garde.
    const before = serverCalls.length;
    await page.getByRole('radio', { name: /Or rose/ }).click();
    await expect.poll(config).toBe('rose-gold-18k set natural marquise-6x3');
    await page.waitForTimeout(800);
    expect(serverCalls.slice(before).filter((u) => u.includes('/configurateur/ring-001'))).toEqual([]);
    await routerUpdate();
    expect(config()).toBe('rose-gold-18k set natural marquise-6x3');
    await expect(page.getByRole('radio', { name: /Or rose/ })).toHaveAttribute('aria-checked', 'true');

    // 3. Le style des boutons (comparaison) tient de la même façon.
    await page.goto('/fr/configurateur/ring-002?boutons=3');
    await page.getByRole('group', { name: 'Style des boutons' }).getByRole('button', { name: '8 · Pavé de diamants' }).click();
    await expect(page).toHaveURL(/boutons=8/);
    await routerUpdate();
    await expect(page).toHaveURL(/boutons=8/);
    await expect(page.locator('[data-buttons]')).toHaveAttribute('data-buttons', '8');
  });

  test('« Partager » copie un lien qui rouvre la configuration, sans les paramètres techniques', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'droits du presse-papiers accordés par Playwright dans Chromium seulement');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }));
    await page.goto(URL);
    await ready(page);
    await page.getByRole('radio', { name: 'Platine', exact: true }).click();
    await page.getByRole('button', { name: 'Partager cette configuration' }).click();
    await expect(page.getByText('Lien copié. Il rouvre cette bague avec les mêmes choix.')).toBeVisible();
    const link = new globalThis.URL(await page.evaluate(() => navigator.clipboard.readText()));
    expect(link.pathname).toBe('/fr/configurateur/ring-001');
    expect(link.searchParams.get('metal')).toBe('platinum-950');
    expect(link.searchParams.has('debug')).toBe(false);
  });

  test('presse-papiers refusé : le lien s’affiche, sélectionné, pour une copie à la main', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { value: undefined });
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('refusé')) } });
    });
    await page.goto(URL);
    await ready(page);
    await page.getByRole('button', { name: 'Partager cette configuration' }).click();
    const field = page.getByLabel('Copiez ce lien pour retrouver ou partager cette configuration :');
    await expect(field).toBeFocused();
    expect(new globalThis.URL(await field.inputValue()).searchParams.get('composition')).toBe('set');
  });
});

test('raccourci « Demander un devis » dans la scène collée en haut, sur écran étroit seulement', async ({ page }) => {
  await page.goto(URL);
  const sticky = page.getByTestId('sticky-quote');
  // Même seuil que la feuille de style (900 px) : ordinateur et Firefox sont larges, téléphone et tablette debout sont étroits.
  if (page.viewportSize()!.width > 900) {
    await expect(sticky).toBeHidden();
    return;
  }
  await expect(sticky).toBeVisible();
  // Pas de molette : elle n'existe pas dans WebKit mobile.
  await page.evaluate(() => window.scrollBy(0, 1200));
  await expect(sticky).toBeInViewport();
  await sticky.click();
  await expect(page.getByRole('heading', { name: 'Votre configuration' })).toBeInViewport();
});

test('pierre de couleur : la pierre centrale prend la couleur choisie, puis redevient un diamant', async ({ page }) => {
  await page.goto('/fr/configurateur/ring-001?debug=1');
  await page.waitForFunction(() => window.__jr?.ready === true, null, { timeout: 60_000 });
  await page.getByRole('button', { name: /^Rubis/ }).click();
  const note = page.getByTestId('color-preview');
  await expect(note).toBeVisible();
  await note.getByRole('button', { name: 'Revoir en diamant' }).click();
  await expect(note).toHaveCount(0);
});
