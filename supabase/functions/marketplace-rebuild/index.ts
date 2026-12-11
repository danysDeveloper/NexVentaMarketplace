import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, deployHookRequest, isOwner, rebuildAccess } from './rebuild.ts';

const DEFAULT_ORIGINS = ['http://localhost:4200'];
const COOLDOWN_MS = 60_000;

function json(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

function allowedOrigins(): string[] {
  const raw = Deno.env.get('BACKOFFICE_ORIGINS') ?? DEFAULT_ORIGINS.join(',');
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

Deno.serve(async (request: Request): Promise<Response> => {
  const cors = corsHeaders(request.headers.get('Origin'), allowedOrigins());

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  if (request.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405, cors);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const ownerId = Deno.env.get('MARKETPLACE_OWNER_ID');
  const deployHookUrl = Deno.env.get('CLOUDFLARE_DEPLOY_HOOK_URL');

  if (!supabaseUrl || !anonKey || !serviceRoleKey || !ownerId || !deployHookUrl) {
    return json({ error: 'server_misconfigured' }, 500, cors);
  }

  const authorization = request.headers.get('Authorization') ?? '';
  const token = authorization.toLowerCase().startsWith('bearer ')
    ? authorization.slice(7).trim()
    : '';

  if (!token) {
    return json({ error: 'unauthorized' }, 401, cors);
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false },
  });
  const { data, error } = await authClient.auth.getUser(token);

  if (error || !data.user) {
    return json({ error: 'unauthorized' }, 401, cors);
  }

  // El dueño se comprueba antes de leer el rate limit: un usuario ajeno
  // nunca debe recibir un 429 que revele el estado de los ajustes.
  if (!isOwner(data.user.id, ownerId)) {
    return json({ error: 'forbidden' }, 403, cors);
  }

  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });
  const { data: settings, error: settingsError } = await serviceClient
    .from('marketplace_settings')
    .select('last_rebuild_requested_at')
    .eq('user_id', ownerId)
    .maybeSingle();

  if (settingsError || !settings) {
    return json({ error: 'settings_unavailable' }, 500, cors);
  }

  const lastRequestedAt =
    typeof settings?.last_rebuild_requested_at === 'string'
      ? settings.last_rebuild_requested_at
      : null;
  const now = new Date();
  const access = rebuildAccess(data.user.id, ownerId, lastRequestedAt, now, COOLDOWN_MS);

  if (access === 403) {
    return json({ error: 'forbidden' }, 403, cors);
  }

  if (access === 429) {
    const last = lastRequestedAt ? Date.parse(lastRequestedAt) : Number.NaN;
    const retryAfter = Number.isNaN(last)
      ? Math.ceil(COOLDOWN_MS / 1000)
      : Math.max(1, Math.ceil((last + COOLDOWN_MS - now.getTime()) / 1000));

    return json({ error: 'rate_limited' }, 429, {
      ...cors,
      'Retry-After': String(retryAfter),
    });
  }

  const hook = deployHookRequest(deployHookUrl);
  try {
    const response = await fetch(hook.url, hook.init);
    if (!response.ok) {
      return json({ error: 'rebuild_failed' }, 502, cors);
    }
  } catch {
    return json({ error: 'rebuild_failed' }, 502, cors);
  }

  // La fecha se captura después del deploy hook: el trigger `touch_updated_at`
  // escribe `updated_at` en la misma transacción, así que ambos valores quedan
  // a milisegundos y el estado no se queda «pendiente» para siempre.
  //
  // Se actualiza la fila existente; un `upsert` reinserta y dispara el trigger
  // BEFORE INSERT de WhatsApp, que rechaza la fila sin número cuando ya hay
  // publicaciones publicadas.
  const { data: updatedSettings, error: updateError } = await serviceClient
    .from('marketplace_settings')
    .update({ last_rebuild_requested_at: new Date().toISOString() })
    .eq('user_id', ownerId)
    .select('user_id')
    .maybeSingle();

  if (updateError || !updatedSettings) {
    return json({ error: 'settings_unavailable' }, 500, cors);
  }

  return json({ status: 'scheduled' }, 202, cors);
});
