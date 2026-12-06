import type { NextConfig } from 'next';
import { TRANSLATED_REDIRECTS_PERMANENT } from './src/config/site';
import { earlyPosterHeaderRules } from './src/lib/configurator/earlyPoster';
import { LOCALES } from './src/lib/configurator/schema';
import { CONFIGURATOR_SEGMENT, configuratorPath, translatedRouteRules } from './src/lib/routes';
import { ring001 } from './src/models/ring-001/definition';
import { ring002 } from './src/models/ring-002/definition';
import { ring003 } from './src/models/ring-003/definition';

// Temporaires avant le lancement, permanentes ensuite : un seul réglage, dans `src/config/site.ts`.
const routes = translatedRouteRules(TRANSLATED_REDIRECTS_PERMANENT);

// Bagues d'atelier, importées une à une : ce fichier ne résout pas les alias d'import (`@/…`) des fichiers qu'il charge, et le
// registre `src/models/index.ts` en utilise. `tests/unit/early-poster.test.ts` vérifie que cette liste est celle du registre.
const POSTER_MODELS = [ring001, ring002, ring003];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    return [
      // La racine mène à l'accueil français. Temporaire : la langue par défaut pourra changer au lancement en Israël.
      { source: '/', destination: '/fr', permanent: false },
      // Configurateur sans modèle (/fr/configurateur, adresse tapée à la main, 404 jusqu'au 6/12) : vers la bague par défaut.
      // Temporaire, comme la racine : le modèle par défaut peut changer. Les paramètres de l'adresse sont gardés.
      ...LOCALES.flatMap((l) =>
        [...new Set([CONFIGURATOR_SEGMENT[l], CONFIGURATOR_SEGMENT.fr])].map((seg) => ({
          source: `/${l}/${seg}`,
          destination: configuratorPath(l),
          permanent: false,
        })),
      ),
      // Anciennes adresses françaises sous /en et /he : vers l'adresse traduite.
      ...routes.redirects,
    ];
  },
  async rewrites() {
    // Adresses traduites (/en/configurator/…) servies par les pages du dossier français.
    return routes.rewrites;
  },
  async headers() {
    return [
      {
        // Modèles 3D : nom versionné à chaque reconstruction, mise en cache longue possible plus tard.
        source: '/models/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=3600' }],
      },
      // Image fixe du configurateur : préchargée dès la réponse du serveur, dans le métal de l'adresse, sans attendre la
      // feuille de style ni le script de la page (`src/lib/configurator/earlyPoster.ts`).
      ...POSTER_MODELS.flatMap((m) =>
        earlyPosterHeaderRules(
          m,
          LOCALES.map((l) => configuratorPath(l, m.id)),
        ),
      ),
    ];
  },
};

export default nextConfig;
