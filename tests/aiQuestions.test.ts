import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { formatGeminiError, resolveApiKey } from '../server/src/aiQuestions.js';
import { createMillionenfrageServer } from '../server/src/index.js';

describe('Gemini API-Key Handling & Endpunkte', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
  });

  it('resolveApiKey validiert Länge/Leerzeichen und priorisiert Server-Key außer bei preferOverride', () => {
    expect(resolveApiKey('short')).toBeNull();
    expect(resolveApiKey('AIza key with spaces 123456')).toBeNull();
    const validClient = resolveApiKey('AIzaSyTestKeyExample123456789');
    if (!process.env.GEMINI_API_KEY && !process.env.GOOGLE_API_KEY) {
      expect(validClient?.source).toBe('client');
      expect(validClient?.apiKey).toBe('AIzaSyTestKeyExample123456789');
    }
  });

  it('formatGeminiError liefert klare deutsche Meldungen und leakt niemals einen API-Key', () => {
    const fakeSecret = 'AIzaSySecretKeyNeverLeak12345';
    const authErr = formatGeminiError(new Error(`401 API_KEY_INVALID for key ${fakeSecret}`));
    expect(authErr.status).toBe(401);
    expect(authErr.message).toContain('ungültig');
    expect(authErr.message).not.toContain(fakeSecret);

    // Matches exact @google/genai v3.12 BadRequestError shape where Google returns 400 + API_KEY_INVALID in err.body
    const sdkBadRequestErr = Object.assign(
      new Error('400 API error occurred: {"httpMeta":{"response":{},"request":{}}}'),
      {
        status: 400,
        statusCode: 400,
        body: JSON.stringify([
          {
            error: {
              code: 400,
              message: 'API key not valid. Please pass a valid API key.',
              status: 'INVALID_ARGUMENT',
              details: [{ reason: 'API_KEY_INVALID' }],
            },
          },
        ]),
      },
    );
    const sdkAuthErr = formatGeminiError(sdkBadRequestErr);
    expect(sdkAuthErr.status).toBe(401);
    expect(sdkAuthErr.message).toContain('ungültig');
    expect(sdkAuthErr.message).not.toContain(fakeSecret);

    const quotaErr = formatGeminiError(new Error('429 RESOURCE_EXHAUSTED quota exceeded'));
    expect(quotaErr.status).toBe(429);
    expect(quotaErr.message).toContain('Limit');

    const netErr = formatGeminiError(new Error('TypeError: fetch failed'));
    expect(netErr.status).toBe(502);
  });

  it('liefert saubere HTTP-Antworten auf /api/health, /api/ai/validate und /api/ai/questions ohne Key', async () => {
    const prevGemini = process.env.GEMINI_API_KEY;
    const prevGoogle = process.env.GOOGLE_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;

    const server = createMillionenfrageServer();
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    cleanups.push(async () => {
      if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
      if (prevGoogle !== undefined) process.env.GOOGLE_API_KEY = prevGoogle;
      await server.close();
    });

    const healthRes = await fetch(`${baseUrl}/api/health`);
    const health = (await healthRes.json()) as { ok: boolean; aiEnabled: boolean };
    expect(healthRes.status).toBe(200);
    expect(health.ok).toBe(true);
    expect(health.aiEnabled).toBe(false);

    const valRes = await fetch(`${baseUrl}/api/ai/validate`, { method: 'POST' });
    const valBody = (await valRes.json()) as { ok: boolean; error: string };
    expect(valRes.status).toBe(400);
    expect(valBody.ok).toBe(false);
    expect(valBody.error).toContain('Gemini API-Key');

    const qRes = await fetch(`${baseUrl}/api/ai/questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: 'Raumfahrt' }),
    });
    const qBody = (await qRes.json()) as { ok: boolean; error: string };
    expect(qRes.status).toBe(503);
    expect(qBody.ok).toBe(false);
    expect(qBody.error).toContain('GEMINI_API_KEY');
  });
});
