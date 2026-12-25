// Default-deny publishing. Cloudflare Pages uploads this whole repo, so anything not on the
// allowlist answers 404 here. The allowlist is `exclude` in _routes.json: Pages serves those
// paths directly, and every other path runs this function. Gate: test_publish_allowlist.mjs.
import routes from '../_routes.json';

const hit = (path) => routes.exclude.some((r) => (r.endsWith('*') ? path.startsWith(r.slice(0, -1)) : path === r));

/** True for a published path, or a spelling Pages redirects to one: /apps.html, /apps/, /index.html. */
export function isPublic(path) {
  const clean = path.replace(/\.html$/, '').replace(/\/index$/, '/');
  return hit(path) || hit(clean) || hit(clean.replace(/\/$/, '') || '/');
}

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  if (isPublic(url.pathname)) return next();
  // The site's own not-found page, whatever file sits at the asked-for path.
  const page = await env.ASSETS.fetch(new URL('/404', url));
  return new Response(request.method === 'HEAD' ? null : page.body, {
    status: 404,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' },
  });
}
