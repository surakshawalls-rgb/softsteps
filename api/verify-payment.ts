import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

interface VercelRequest extends IncomingMessage {
  body?: Record<string, unknown>;
}

interface VercelResponse extends ServerResponse {
  status(code: number): VercelResponse;
  json(body: Record<string, unknown>): void;
}

function send(res: VercelResponse, status: number, body: Record<string, unknown>): void {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(body);
}

function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const code = randomBytes(3).toString('hex').toUpperCase();
  return `SSC-${y}${m}${d}-${code}`;
}

export default function handler(req: VercelRequest, res: VercelResponse): void {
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

  const body = (req.body ?? {}) as Record<string, unknown>;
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
}
