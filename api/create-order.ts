import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import Razorpay from 'razorpay';

const SUPPORTED_CURRENCIES = new Set([
  'INR',
  'USD',
  'EUR',
  'GBP',
  'AED',
  'SGD',
  'AUD',
  'CAD',
  'JPY',
  'CHF',
]);

type MaybeParsedRequest = IncomingMessage & { body?: unknown };

function send(res: ServerResponse, status: number, body: Record<string, unknown>): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

async function readJsonBody(req: MaybeParsedRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body) as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 100_000) throw new Error('Request payload too large.');
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

function sanitizeReceipt(raw: unknown): string {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    if (cleaned.length > 0) return cleaned;
  }
  const stamp = Date.now().toString(36).toUpperCase();
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `SSC_${stamp}_${suffix}`.slice(0, 40);
}

function sanitizeNotes(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 15);
  const notes: Record<string, string> = {};
  for (const [key, value] of entries) {
    const cleanKey = key.trim().slice(0, 64);
    if (!cleanKey) continue;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      notes[cleanKey] = String(value).trim().slice(0, 256);
    }
  }
  return Object.keys(notes).length > 0 ? notes : undefined;
}

export default async function handler(req: MaybeParsedRequest, res: ServerResponse): Promise<void> {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      send(res, 405, { error: 'Method not allowed. Use POST.' });
      return;
    }

    const keyId = process.env['RAZORPAY_KEY_ID']?.trim();
    const keySecret = process.env['RAZORPAY_KEY_SECRET']?.trim();
    if (!keyId || !keySecret) {
      send(res, 500, { error: 'Payment gateway is not configured on the server.' });
      return;
    }

    let body: Record<string, unknown>;
    try {
      body = await readJsonBody(req);
    } catch {
      send(res, 400, { error: 'Invalid JSON request body.' });
      return;
    }

    const rawAmount = Number(body['amount']);
    if (!Number.isFinite(rawAmount) || !Number.isInteger(rawAmount) || rawAmount < 100) {
      send(res, 400, { error: 'Amount must be an integer of at least 100 paise (minimum unit).' });
      return;
    }

    const currency =
      typeof body['currency'] === 'string' && body['currency'].trim()
        ? body['currency'].trim().toUpperCase()
        : 'INR';

    if (!/^[A-Z]{3}$/.test(currency) || !SUPPORTED_CURRENCIES.has(currency)) {
      send(res, 400, { error: `Unsupported currency "${currency}".` });
      return;
    }

    const receipt = sanitizeReceipt(body['receipt']);
    const notes = sanitizeNotes(body['notes']);

    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const order = await razorpay.orders.create({
      amount: rawAmount,
      currency,
      receipt,
      ...(notes ? { notes } : {}),
    });

    send(res, 200, {
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      receipt: order.receipt,
      status: order.status,
      key_id: keyId,
    });
  } catch (err) {
    const obj = (err ?? {}) as {
      statusCode?: number;
      error?: { description?: string; code?: string };
      message?: string;
    };
    const description = obj.error?.description ?? obj.message ?? 'Unable to create Razorpay order.';
    const isAuthError =
      obj.statusCode === 401 ||
      /auth|invalid api key|unauthorized/i.test(String(obj.error?.code ?? '') + ' ' + description);

    console.error('Vercel create-order error:', isAuthError ? 'AUTH_FAILED' : 'API_ERROR', description);
    send(res, isAuthError ? 401 : 500, {
      error: isAuthError
        ? 'Payment gateway authentication failed. Please check server API keys.'
        : description,
    });
  }
}
