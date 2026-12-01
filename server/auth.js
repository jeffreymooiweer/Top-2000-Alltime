import { randomBytes } from 'node:crypto';

const providers = {
  spotify: {
    authorize: 'https://accounts.spotify.com/authorize', token: 'https://accounts.spotify.com/api/token',
    scope: 'playlist-modify-public playlist-modify-private user-read-private user-read-email',
  },
  youtube: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token',
    scope: 'https://www.googleapis.com/auth/youtube.force-ssl',
  },
};

function redirect(url, cookie) {
  const headers = { location: url.toString(), 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' };
  if (cookie) headers['Set-Cookie'] = cookie;
  return new Response(null, { status: 302, headers });
}

export async function handleAuth(request, service, action, env) {
  const url = new URL(request.url);
  const provider = providers[service];
  const clientId = env[service.toUpperCase() + '_CLIENT_ID'];
  const clientSecret = env[service.toUpperCase() + '_CLIENT_SECRET'];
  const official = ['top2000allertijden.nl', 'www.top2000allertijden.nl', 'api.top2000allertijden.nl'].includes(url.hostname);
  const base = env.REDIRECT_URI || (official ? 'https://api.top2000allertijden.nl' : url.origin + '/api');
  const callback = new URL(base.replace(/\/$/, '') + '/auth/' + service + '/callback');
  const frontend = new URL(env.FRONTEND_URL || (official ? 'https://top2000allertijden.nl' : url.origin));
  const cookieName = 'top2000_state_' + service;
  const cookieFlags = '; HttpOnly; SameSite=Lax; Path=/' + (callback.protocol === 'https:' ? '; Secure' : '');
  const clearCookie = cookieName + '=; Max-Age=0' + cookieFlags;

  if (!clientId || !clientSecret) {
    if (action === 'login') {
      frontend.searchParams.set('error', service + ' is nog niet geconfigureerd.');
      return redirect(frontend);
    }
    return Response.json({ error: 'Provider is not configured' }, { status: 503 });
  }
  if (action === 'login') {
    // Set the host-only cookie on the same host that receives the provider callback.
    if (url.origin !== callback.origin) {
      return redirect(new URL(callback.pathname.replace(/callback$/, 'login'), callback));
    }
    const state = randomBytes(32).toString('base64url');
    const auth = new URL(provider.authorize);
    auth.search = new URLSearchParams({ response_type: 'code', client_id: clientId, scope: provider.scope, redirect_uri: callback.href, state });
    if (service === 'youtube') {
      auth.searchParams.set('access_type', 'offline');
      auth.searchParams.set('prompt', 'consent');
    }
    return redirect(auth, cookieName + '=' + state + '; Max-Age=600' + cookieFlags);
  }
  const body = new URLSearchParams({ client_id: clientId, client_secret: clientSecret });
  if (action === 'callback') {
    const state = url.searchParams.get('state');
    const cookie = (request.headers.get('cookie') || '').split(';').map(part => part.trim());
    if (!state || !cookie.includes(cookieName + '=' + state) || !url.searchParams.get('code')) {
      frontend.searchParams.set('error', 'De aanmelding is verlopen of geannuleerd. Probeer het opnieuw.');
      return redirect(frontend, clearCookie);
    }
    body.set('grant_type', 'authorization_code');
    body.set('code', url.searchParams.get('code'));
    body.set('redirect_uri', callback.href);
  } else {
    let refreshToken = url.searchParams.get('refresh_token'); // Previously published clients used GET.
    if (request.method === 'POST') {
      try { refreshToken = (await request.json()).refresh_token; } catch { return new Response('Invalid JSON', {status: 400}); }
    }
    if (!refreshToken || typeof refreshToken !== 'string') return new Response('Missing refresh token', { status: 400 });
    body.set('grant_type', 'refresh_token');
    body.set('refresh_token', refreshToken);
  }
  const response = await fetch(provider.token, { method: 'POST', body, signal: AbortSignal.timeout(10000) });
  const tokens = await response.json();
  if (!response.ok || !tokens.access_token) {
    if (action === 'refresh') return Response.json({ error: 'Token refresh failed' }, { status: 400 });
    frontend.searchParams.set('error', 'De muziekdienst kon de aanmelding niet afronden.');
    return redirect(frontend, clearCookie);
  }
  if (action === 'refresh') return Response.json(tokens);
  const result = new URLSearchParams({ service, access_token: tokens.access_token });
  if (tokens.refresh_token) result.set('refresh_token', tokens.refresh_token);
  if (tokens.expires_in) result.set('expires_in', String(tokens.expires_in));
  frontend.hash = 'callback&' + result;
  return redirect(frontend, clearCookie);
}
