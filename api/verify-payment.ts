import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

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

function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const code = randomBytes(3).toString('hex').toUpperCase();
  return `SSC-${y}${m}${d}-${code}`;
}

export default async function handler(req: MaybeParsedRequest, res: ServerResponse): Promise<void> {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      send(res, 405, { verified: false, error: 'Method not allowed. Use POST.' });
      return;
    }

    const keySecret = process.env['RAZORPAY_KEY_SECRET']?.trim();
    if (!keySecret) {
      send(res, 500, { verified: false, error: 'Payment gateway is not configured on the server.' });
      return;
    }

    let body: Record<string, unknown>;
    try {
      body = await readJsonBody(req);
    } catch {
      send(res, 400, { verified: false, error: 'Invalid JSON request body.' });
      return;
    }

    const razorpayOrderId =
      typeof body['razorpay_order_id'] === 'string' ? body['razorpay_order_id'].trim() : '';
    const razorpayPaymentId =
      typeof body['razorpay_payment_id'] === 'string' ? body['razorpay_payment_id'].trim() : '';
    const razorpaySignature =
      typeof body['razorpay_signature'] === 'string' ? body['razorpay_signature'].trim() : '';

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      send(res, 400, {
        verified: false,
        error: 'Missing required fields: razorpay_order_id, razorpay_payment_id, and razorpay_signature.',
      });
      return;
    }

    const generatedSignature = createHmac('sha256', keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    const expectedBuf = Buffer.from(generatedSignature, 'utf8');
    const receivedBuf = Buffer.from(razorpaySignature, 'utf8');
    const isMatch =
      expectedBuf.length === receivedBuf.length && timingSafeEqual(expectedBuf, receivedBuf);

    if (!isMatch) {
      send(res, 400, {
        verified: false,
        error: 'Payment signature mismatch. Payment could not be verified.',
      });
      return;
    }

    send(res, 200, {
      verified: true,
      order_number: generateOrderNumber(),
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      verified_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Vercel verify-payment error:', err instanceof Error ? err.message : err);
    send(res, 500, { verified: false, error: 'Unexpected error while verifying payment.' });
  }
}
