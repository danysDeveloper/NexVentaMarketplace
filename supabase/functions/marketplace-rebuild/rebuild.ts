export interface DeployHookRequest {
  readonly url: string;
  readonly init: {
    readonly method: 'POST';
  };
}

export type RebuildAccess = 202 | 403 | 429;

const DEFAULT_COOLDOWN_MS = 60_000;

/** Solo el dueño configurado puede solicitar una reconstrucción. */
export function isOwner(
  userId: string | null | undefined,
  ownerId: string | null | undefined,
): boolean {
  return (
    typeof userId === 'string' &&
    typeof ownerId === 'string' &&
    userId.length > 0 &&
    ownerId.length > 0 &&
    userId === ownerId
  );
}

/** Permite la reconstrucción si no hay solicitud previa o si pasó el cooldown. */
export function rebuildAllowed(
  lastRequestedAt: string | null,
  now: Date,
  cooldownMs: number = DEFAULT_COOLDOWN_MS,
): boolean {
  if (!lastRequestedAt) {
    return true;
  }

  const last = Date.parse(lastRequestedAt);
  if (Number.isNaN(last)) {
    return true;
  }

  return now.getTime() - last >= cooldownMs;
}

/**
 * Devuelve cabeceras CORS solo para un origen permitido. Un origen
 * desconocido no recibe `Access-Control-Allow-Origin`.
 */
export function corsHeaders(
  origin: string | null,
  allowedOrigins: readonly string[],
): Record<string, string> {
  const headers: Record<string, string> = {
    Vary: 'Origin',
    'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };

  if (origin && allowedOrigins.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }

  return headers;
}

export function deployHookRequest(url: string): DeployHookRequest {
  return { url, init: { method: 'POST' } };
}

/**
 * Decide el resultado de una solicitud ya autenticada. El dueño se
 * comprueba antes del rate limit: un usuario ajeno nunca recibe 429.
 */
export function rebuildAccess(
  userId: string | null | undefined,
  ownerId: string | null | undefined,
  lastRequestedAt: string | null,
  now: Date,
  cooldownMs: number = DEFAULT_COOLDOWN_MS,
): RebuildAccess {
  if (!isOwner(userId, ownerId)) {
    return 403;
  }

  if (!rebuildAllowed(lastRequestedAt, now, cooldownMs)) {
    return 429;
  }

  return 202;
}
