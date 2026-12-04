import { LIBRARY_ENABLED } from '@/config/library';
import { apercu } from '@/lib/bot/apercu';
import { getAnyModel } from '@/models';

/*
 * Adresse du bot (cahier du configurateur, BOT-02 à BOT-08) : lecture seule, sans clé, réponse JSON qui peut être mise en cache,
 * appel permis depuis un autre domaine. Aucune donnée de client n'est reçue ni gardée (BOT-06) ; aucun message d'erreur interne.
 * Servie seulement avec l'interrupteur ouvert (SEC-07).
 */

const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Cache-Control': 'public, max-age=300, s-maxage=86400',
  'X-Robots-Tag': 'noindex',
};

export function GET(request: Request) {
  if (!LIBRARY_ENABLED) return new Response(JSON.stringify({ ok: false, error: 'introuvable' }), { status: 404, headers: HEADERS });
  const url = new URL(request.url);
  if (url.search.length > 1000) return new Response(JSON.stringify({ ok: false, error: 'adresse trop longue' }), { status: 400, headers: HEADERS });
  try {
    const { status, body } = apercu(url.searchParams, url.origin, getAnyModel);
    return new Response(JSON.stringify(body), { status, headers: HEADERS });
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'erreur du site' }), { status: 500, headers: { ...HEADERS, 'Cache-Control': 'no-store' } });
  }
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: { ...HEADERS, 'Access-Control-Allow-Methods': 'GET, OPTIONS' } });
}
