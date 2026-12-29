import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import Razorpay from 'razorpay';

export interface CreateOrderInput {
  amount?: unknown;
  currency?: unknown;
  receipt?: unknown;
  notes?: unknown;
}

export interface VerifyPaymentInput {
  razorpay_order_id?: unknown;
  razorpay_payment_id?: unknown;
  razorpay_signature?: unknown;
}

export interface ApiResult {
  status: number;
  body: Record<string, unknown>;
}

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

function getCredentials(): { keyId: string; keySecret: string } | null {
  const keyId = process.env['RAZORPAY_KEY_ID']?.trim();
  const keySecret = process.env['RAZORPAY_KEY_SECRET']?.trim();
  if (!keyId || !keySecret) return null;
  return { keyId, keySecret };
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

export function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const code = randomBytes(3).toString('hex').toUpperCase();
  return `SSC-${y}${m}${d}-${code}`;
}

function extractRazorpayError(err: unknown): { isAuthError: boolean; message: string } {
  const obj = (err ?? {}) as {
    statusCode?: number;
    error?: { description?: string; code?: string };
    message?: string;
  };
  const description = obj.error?.description ?? obj.message ?? 'Unable to create Razorpay order.';
  const isAuthError =
    obj.statusCode === 401 ||
    /auth|invalid api key|unauthorized/i.test(String(obj.error?.code ?? '') + ' ' + description);
  return { isAuthError, message: description };
}

export async function handleCreateOrder(input: CreateOrderInput): Promise<ApiResult> {
  const creds = getCredentials();
  if (!creds) {
    return {
      status: 500,
      body: { error: 'Payment gateway is not configured on the server.' },
    };
  }

  const rawAmount = Number(input?.amount);
  if (!Number.isFinite(rawAmount) || !Number.isInteger(rawAmount) || rawAmount < 100) {
    return {
      status: 400,
      body: { error: 'Amount must be an integer of at least 100 paise (minimum unit).' },
    };
  }

  const currency =
    typeof input?.currency === 'string' && input.currency.trim()
      ? input.currency.trim().toUpperCase()
      : 'INR';

  if (!/^[A-Z]{3}$/.test(currency) || !SUPPORTED_CURRENCIES.has(currency)) {
    return {
      status: 400,
      body: { error: `Unsupported currency "${currency}".` },
    };
  }

  const receipt = sanitizeReceipt(input?.receipt);
  const notes = sanitizeNotes(input?.notes);

  try {
    const razorpay = new Razorpay({
      key_id: creds.keyId,
      key_secret: creds.keySecret,
    });

    const order = await razorpay.orders.create({
      amount: rawAmount,
      currency,
      receipt,
      ...(notes ? { notes } : {}),
    });

    return {
      status: 200,
      body: {
        order_id: order.id,
        amount: order.amount,
        currency: order.currency,
        receipt: order.receipt,
        status: order.status,
        key_id: creds.keyId,
      },
    };
  } catch (err) {
    const { isAuthError, message } = extractRazorpayError(err);
    console.error('Razorpay create-order error:', isAuthError ? 'AUTH_FAILED' : 'API_ERROR', message);
    return {
      status: isAuthError ? 401 : 500,
      body: {
        error: isAuthError
          ? 'Payment gateway authentication failed. Please check server API keys.'
          : message,
      },
    };
  }
}

export function handleVerifyPayment(input: VerifyPaymentInput): ApiResult {
  const creds = getCredentials();
  if (!creds) {
    return {
      status: 500,
      body: { verified: false, error: 'Payment gateway is not configured on the server.' },
    };
  }

  const razorpayOrderId =
    typeof input?.razorpay_order_id === 'string' ? input.razorpay_order_id.trim() : '';
  const razorpayPaymentId =
    typeof input?.razorpay_payment_id === 'string' ? input.razorpay_payment_id.trim() : '';
  const razorpaySignature =
    typeof input?.razorpay_signature === 'string' ? input.razorpay_signature.trim() : '';

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return {
      status: 400,
      body: {
        verified: false,
        error: 'Missing required fields: razorpay_order_id, razorpay_payment_id, and razorpay_signature.',
      },
    };
  }

  const generatedSignature = createHmac('sha256', creds.keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(generatedSignature, 'utf8');
  const receivedBuf = Buffer.from(razorpaySignature, 'utf8');

  const isMatch =
    expectedBuf.length === receivedBuf.length && timingSafeEqual(expectedBuf, receivedBuf);

  if (!isMatch) {
    return {
      status: 400,
      body: {
        verified: false,
        error: 'Payment signature mismatch. Payment could not be verified.',
      },
    };
  }

  return {
    status: 200,
    body: {
      verified: true,
      order_number: generateOrderNumber(),
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      verified_at: new Date().toISOString(),
    },
  };
}
