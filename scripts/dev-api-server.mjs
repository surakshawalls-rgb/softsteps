import 'dotenv/config';
import express from 'express';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import Razorpay from 'razorpay';

const PORT = Number(process.env['API_PORT'] || 4000);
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

function getCredentials() {
  const keyId = process.env['RAZORPAY_KEY_ID']?.trim();
  const keySecret = process.env['RAZORPAY_KEY_SECRET']?.trim();
  if (!keyId || !keySecret) return null;
  return { keyId, keySecret };
}

function sanitizeReceipt(raw) {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    if (cleaned.length > 0) return cleaned;
  }
  return `SSC_${Date.now().toString(36).toUpperCase()}_${randomBytes(3).toString('hex').toUpperCase()}`.slice(0, 40);
}

function sanitizeNotes(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const notes = {};
  for (const [key, value] of Object.entries(raw).slice(0, 15)) {
    const cleanKey = key.trim().slice(0, 64);
    if (!cleanKey) continue;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      notes[cleanKey] = String(value).trim().slice(0, 256);
    }
  }
  return Object.keys(notes).length > 0 ? notes : undefined;
}

function generateOrderNumber() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `SSC-${y}${m}${d}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

const app = express();
app.use(express.json({ limit: '100kb' }));

app.post('/api/create-order', async (req, res) => {
  const creds = getCredentials();
  if (!creds) {
    res.status(500).json({ error: 'Payment gateway is not configured on the server.' });
    return;
  }

  const rawAmount = Number(req.body?.amount);
  if (!Number.isFinite(rawAmount) || !Number.isInteger(rawAmount) || rawAmount < 100) {
    res.status(400).json({ error: 'Amount must be an integer of at least 100 paise (minimum unit).' });
    return;
  }

  const currency =
    typeof req.body?.currency === 'string' && req.body.currency.trim()
      ? req.body.currency.trim().toUpperCase()
      : 'INR';

  if (!/^[A-Z]{3}$/.test(currency) || !SUPPORTED_CURRENCIES.has(currency)) {
    res.status(400).json({ error: `Unsupported currency "${currency}".` });
    return;
  }

  try {
    const razorpay = new Razorpay({ key_id: creds.keyId, key_secret: creds.keySecret });
    const order = await razorpay.orders.create({
      amount: rawAmount,
      currency,
      receipt: sanitizeReceipt(req.body?.receipt),
      ...(sanitizeNotes(req.body?.notes) ? { notes: sanitizeNotes(req.body?.notes) } : {}),
    });

    res.status(200).json({
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      receipt: order.receipt,
      status: order.status,
      key_id: creds.keyId,
    });
  } catch (err) {
    const description = err?.error?.description ?? err?.message ?? 'Unable to create Razorpay order.';
    const isAuthError =
      err?.statusCode === 401 ||
      /auth|invalid api key|unauthorized/i.test(String(err?.error?.code ?? '') + ' ' + description);

    console.error('Razorpay create-order error:', isAuthError ? 'AUTH_FAILED' : 'API_ERROR', description);
    res.status(isAuthError ? 401 : 500).json({
      error: isAuthError
        ? 'Payment gateway authentication failed. Please check server API keys.'
        : description,
    });
  }
});

app.post('/api/verify-payment', (req, res) => {
  const creds = getCredentials();
  if (!creds) {
    res.status(500).json({ verified: false, error: 'Payment gateway is not configured on the server.' });
    return;
  }

  const orderId = typeof req.body?.razorpay_order_id === 'string' ? req.body.razorpay_order_id.trim() : '';
  const paymentId = typeof req.body?.razorpay_payment_id === 'string' ? req.body.razorpay_payment_id.trim() : '';
  const signature = typeof req.body?.razorpay_signature === 'string' ? req.body.razorpay_signature.trim() : '';

  if (!orderId || !paymentId || !signature) {
    res.status(400).json({
      verified: false,
      error: 'Missing required fields: razorpay_order_id, razorpay_payment_id, and razorpay_signature.',
    });
    return;
  }

  const expected = createHmac('sha256', creds.keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(signature, 'utf8');

  if (expectedBuf.length !== receivedBuf.length || !timingSafeEqual(expectedBuf, receivedBuf)) {
    res.status(400).json({
      verified: false,
      error: 'Payment signature mismatch. Payment could not be verified.',
    });
    return;
  }

  res.status(200).json({
    verified: true,
    order_number: generateOrderNumber(),
    razorpay_order_id: orderId,
    razorpay_payment_id: paymentId,
    verified_at: new Date().toISOString(),
  });
});

app.listen(PORT, () => {
  console.log(`Soft Steps Razorpay API listening on http://localhost:${PORT}`);
});
