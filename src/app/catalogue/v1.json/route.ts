import { LIBRARY_ENABLED } from '@/config/library';
import { buildCatalogue } from '@/lib/bot/catalogue';
import { listModels } from '@/models';

/** Catalogue du bot (cahier du configurateur, BOT-01) : fichier statique, fabriqué à la construction ; servi avec l'interrupteur ouvert. */
export const dynamic = 'force-static';

export function GET() {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=300', 'X-Robots-Tag': 'noindex' };
  if (!LIBRARY_ENABLED) return new Response(JSON.stringify({ ok: false, error: 'introuvable' }), { status: 404, headers });
  return new Response(JSON.stringify(buildCatalogue(listModels()), null, 2), { headers });
}
