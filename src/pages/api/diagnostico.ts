import type { APIRoute } from 'astro';

export const prerender = false;

// Endpoint temporal de diagnóstico — se eliminará tras usarlo.
const mask = (s: string) => (s ? `${s.slice(0, 12)}…${s.slice(-6)} (${s.length} chars)` : '(vacía)');

export const GET: APIRoute = async () => {
  const key = process.env.BREVO_API_KEY || '';
  const listId = process.env.BREVO_LIST_ID || '';
  const secret = process.env.TURNSTILE_SECRET || '';

  let brevoStatus = 0;
  let brevoBody = '';
  const testEmail = `diag-${Date.now()}@example.com`;

  try {
    if (key) {
      const r = await fetch('https://api.brevo.com/v3/contacts', {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          'api-key': key,
        },
        body: JSON.stringify({
          email: testEmail,
          attributes: { NOMBRE: 'Diagnóstico' },
          listIds: listId ? [Number(listId)] : [],
          updateEnabled: true,
        }),
      });
      brevoStatus = r.status;
      brevoBody = (await r.text()).slice(0, 400);

      // Limpieza: eliminar el contacto de prueba
      if (r.ok) {
        await fetch(`https://api.brevo.com/v3/contacts/${encodeURIComponent(testEmail)}`, {
          method: 'DELETE',
          headers: { accept: 'application/json', 'api-key': key },
        });
      }
    }
  } catch (e) {
    brevoBody = String(e).slice(0, 400);
  }

  return new Response(
    JSON.stringify(
      {
        env: {
          BREVO_API_KEY: mask(key),
          BREVO_LIST_ID: listId ? `${listId}` : '(vacía)',
          TURNSTILE_SECRET: secret ? `(${secret.length} chars)` : '(vacía)',
          TURNSTILE_SITEKEY: 'presente' in process.env ? 'ok' : '(no verificada)',
        },
        brevo: { status: brevoStatus, body: brevoBody },
      },
      null,
      2,
    ),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
};