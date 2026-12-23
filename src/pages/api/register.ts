import type { APIRoute } from 'astro';

export const prerender = false;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME_LENGTH = 80;
const MAX_EMAIL_LENGTH = 254;
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const json = (data: unknown, status: number) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/**
 * Sanitiza un valor antes de enviarlo a Brevo:
 * elimina caracteres de control y prefijos de fórmula (=, +, -, @, tab)
 * para evitar CSV/Formula Injection si la lista se exporta a Excel o Calc.
 */
const sanitize = (value: string): string =>
  value
    // Remove control characters (including newlines, tabs, CR)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/^[=+\-@\t\r]+/, '')
    .trim();

export const POST: APIRoute = async ({ request }) => {
  try {
    let data: Record<string, unknown>;
    try {
      data = (await request.json()) as Record<string, unknown>;
    } catch {
      return json({ error: 'Solicitud no válida.' }, 400);
    }

    const nombre = String(data.nombre ?? '').trim();
    const email = String(data.correo ?? '').trim().toLowerCase();
    const honeypot = String(data.website ?? '').trim();
    const turnstileToken = String(data['cf-turnstile-response'] ?? '');

    // If a bot fills the hidden field, respond 200 without storing anything
    if (honeypot) {
      return json({ ok: true }, 200);
    }

    // Server-side validation
    if (!nombre || nombre.length > MAX_NAME_LENGTH || !email || !EMAIL_REGEX.test(email) || email.length > MAX_EMAIL_LENGTH) {
      return json({ error: 'Nombre o correo no válidos.' }, 400);
    }

    // Verify Turnstile token on the server
    const turnstileSecret = process.env.TURNSTILE_SECRET || import.meta.env.TURNSTILE_SECRET;
    if (!turnstileSecret) {
      return json({ error: 'Error procesando la solicitud.' }, 500);
    }

    const turnstileBody = new URLSearchParams({
      secret: turnstileSecret,
      response: turnstileToken,
    });

    const turnstileResult = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: turnstileBody,
    });

    if (!turnstileResult.ok) {
      return json({ error: 'No se pudo verificar la seguridad.' }, 500);
    }

    const turnstileData = (await turnstileResult.json()) as { success?: boolean };
    if (!turnstileData.success) {
      return json({ error: 'Verificación de seguridad fallida.' }, 403);
    }

    // Create or update the Brevo contact
    const brevoApiKey = process.env.BREVO_API_KEY || import.meta.env.BREVO_API_KEY;
    const brevoListId = Number(process.env.BREVO_LIST_ID || import.meta.env.BREVO_LIST_ID);

    if (!brevoApiKey || !brevoListId) {
      return json({ error: 'Error procesando la solicitud.' }, 500);
    }

    const brevoResponse = await fetch('https://api.brevo.com/v3/contacts', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': brevoApiKey,
      },
      body: JSON.stringify({
        email,
        attributes: {
          NOMBRE: sanitize(nombre),
        },
        listIds: [brevoListId],
        updateEnabled: true, // Update the contact if the email already exists
      }),
    });

    // Brevo returns 201 (created) or 204 (updated)
    if (!brevoResponse.ok) {
      return json({ error: 'No se pudo completar el registro.' }, 502);
    }

    return json({ ok: true }, 200);
  } catch {
    return json({ error: 'Error procesando la solicitud.' }, 500);
  }
};