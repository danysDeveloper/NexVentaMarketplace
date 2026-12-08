import { describe, expect, it } from 'vitest';
import {
  corsHeaders,
  deployHookRequest,
  isOwner,
  rebuildAccess,
  rebuildAllowed,
} from './rebuild';

const OWNER = 'owner-1';
const NOW = new Date('2026-12-08T12:00:00.000Z');

function secondsBefore(seconds: number): string {
  return new Date(NOW.getTime() - seconds * 1000).toISOString();
}

describe('isOwner', () => {
  it('solo es verdadero con ids no vacíos e iguales', () => {
    expect(isOwner('owner-1', 'owner-1')).toBe(true);
    expect(isOwner('owner-1', 'owner-2')).toBe(false);
    expect(isOwner('', '')).toBe(false);
    expect(isOwner('', 'owner-1')).toBe(false);
    expect(isOwner(null, 'owner-1')).toBe(false);
    expect(isOwner(undefined, undefined)).toBe(false);
  });
});

describe('rebuildAllowed', () => {
  it('permite cuando no hay solicitud previa', () => {
    expect(rebuildAllowed(null, NOW)).toBe(true);
  });

  it('bloquea dentro de los 60 segundos', () => {
    expect(rebuildAllowed(secondsBefore(1), NOW)).toBe(false);
    expect(rebuildAllowed(secondsBefore(59), NOW)).toBe(false);
  });

  it('permite a los 60 segundos o más', () => {
    expect(rebuildAllowed(secondsBefore(60), NOW)).toBe(true);
    expect(rebuildAllowed(secondsBefore(61), NOW)).toBe(true);
  });

  it('acepta un cooldown personalizado', () => {
    expect(rebuildAllowed(secondsBefore(5), NOW, 5_000)).toBe(true);
    expect(rebuildAllowed(secondsBefore(4), NOW, 5_000)).toBe(false);
  });

  it('permite si el timestamp es inválido para no bloquear el backoffice', () => {
    expect(rebuildAllowed('no-es-una-fecha', NOW)).toBe(true);
  });
});

describe('corsHeaders', () => {
  it('devuelve el origen permitido y nunca comodín', () => {
    const headers = corsHeaders('http://localhost:4200', ['http://localhost:4200']);

    expect(headers['Access-Control-Allow-Origin']).toBe('http://localhost:4200');
    expect(headers['Access-Control-Allow-Origin']).not.toBe('*');
    expect(headers['Access-Control-Allow-Methods']).toBe('POST, OPTIONS');
    expect(headers['Vary']).toBe('Origin');
  });

  it('no devuelve CORS para un origen no permitido', () => {
    const headers = corsHeaders('https://evil.example', ['http://localhost:4200']);

    expect(headers['Access-Control-Allow-Origin']).toBeUndefined();
  });

  it('no devuelve CORS si falta el origen', () => {
    const headers = corsHeaders(null, ['http://localhost:4200']);

    expect(headers['Access-Control-Allow-Origin']).toBeUndefined();
  });
});

describe('deployHookRequest', () => {
  it('usa POST', () => {
    expect(deployHookRequest('https://example.com/hook')).toEqual({
      url: 'https://example.com/hook',
      init: { method: 'POST' },
    });
  });
});

describe('rebuildAccess', () => {
  it('devuelve 403 para un usuario ajeno antes de mirar el rate limit', () => {
    expect(rebuildAccess('intruso', OWNER, secondsBefore(1), NOW)).toBe(403);
  });

  it('devuelve 429 para el dueño dentro del cooldown', () => {
    expect(rebuildAccess(OWNER, OWNER, secondsBefore(1), NOW)).toBe(429);
  });

  it('devuelve 202 para el dueño sin solicitud previa o fuera del cooldown', () => {
    expect(rebuildAccess(OWNER, OWNER, null, NOW)).toBe(202);
    expect(rebuildAccess(OWNER, OWNER, secondsBefore(60), NOW)).toBe(202);
  });
});
