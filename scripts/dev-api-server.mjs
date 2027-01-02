import 'dotenv/config';
import express from 'express';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import Razorpay from 'razorpay';
import { GoogleGenAI } from '@google/genai';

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

// =============================================================================
// Shared Razorpay helpers
// =============================================================================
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

// =============================================================================
// Cached AI Rug Concierge helpers (minimizes Supabase + Gemini API calls)
// =============================================================================
const KNOWLEDGE_TTL_MS = 15 * 60 * 1000;
const RESPONSE_TTL_MS = 10 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 20;

let knowledgeCache = null;
const responseCache = new Map();
const rateBuckets = new Map();

function normalizeQuery(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function checkRateLimit(ip) {
  const now = Date.now();
  const stamps = (rateBuckets.get(ip) ?? []).filter(ts => now - ts < RATE_LIMIT_WINDOW_MS);
  if (stamps.length >= RATE_LIMIT_MAX) return false;
  stamps.push(now);
  rateBuckets.set(ip, stamps);
  return true;
}

async function fetchPublic(baseUrl, apiKey, path) {
  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/rest/v1/${path}`, {
    headers: { apikey: apiKey },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} on ${path}`);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

async function getKnowledge() {
  const now = Date.now();
  if (knowledgeCache && knowledgeCache.expiresAt > now) {
    return knowledgeCache;
  }

  const supabaseUrl = process.env['SUPABASE_URL']?.trim() || 'https://quunysyiuzjuhytbcpon.supabase.co';
  const supabaseKey =
    process.env['SUPABASE_PUBLISHABLE_KEY']?.trim() ||
    process.env['SUPABASE_ANON_KEY']?.trim() ||
    'sb_publishable_WZ9BRSlja7Ez00frqn0WHg_SzjxL51A';

  try {
    const [products, categories, collections, materials, offers] = await Promise.all([
      fetchPublic(
        supabaseUrl,
        supabaseKey,
        'products?select=product_code,name,slug,base_price,currency,primary_color,style,specifications,category:categories(name),material:materials(name)&status=eq.active&verification_status=eq.verified&order=featured.desc,is_best_seller.desc,created_at.desc&limit=80',
      ),
      fetchPublic(supabaseUrl, supabaseKey, 'categories?select=name,slug&is_active=eq.true&order=sort_order.asc'),
      fetchPublic(supabaseUrl, supabaseKey, 'collections?select=name,slug&is_active=eq.true&order=sort_order.asc'),
      fetchPublic(supabaseUrl, supabaseKey, 'materials?select=name&is_active=eq.true&order=name.asc'),
      fetchPublic(supabaseUrl, supabaseKey, 'product_offers?select=name,discount_type,discount_value&is_active=eq.true').catch(() => []),
    ]);

    const productLines = products
      .map(p => {
        const price = p.base_price ?? p.specifications?.size_3x5_price;
        return `- ${p.name} | Code:${p.product_code ?? ''} | Cat:${p.category?.name ?? ''} | Mat:${p.material?.name ?? ''} | Color:${p.primary_color ?? ''} | Size:${p.specifications?.size ?? 'Standard'} | Price:${price != null ? `${p.currency || 'INR'} ${price}` : 'Ask'} | URL:/products/${p.slug}`;
      })
      .join('\n');

    const offerLines = offers.length
      ? offers.map(o => `- ${o.name}: ${o.discount_value}${o.discount_type === 'percent' ? '%' : ' INR'} off`).join('\n')
      : 'No active promotional offers right now.';

    const systemInstruction = `You are the official AI Rug Concierge for Soft Steps Carpets & Rugs (Bhadohi, Uttar Pradesh, India).
Use ONLY the public info below. Never invent prices, stock, or internal secrets. Keep replies concise and helpful, and include exact clickable routes (/shop, /products/<slug>, /custom-requirement, /enquiries, /cart, /orders/track).
- Markets: Export to 40+ countries worldwide with insured air/sea freight.
- Delivery: 7–14 business days across India; 12–21 business days international.
- Payments: Razorpay Standard Checkout (Cards, UPI, Netbanking, Wallets) on /cart -> /checkout.
- Tracking: Instant Order ID (SSC-YYYYMMDD-XXXXXX) & printable receipt; track at /orders/track.
- Contact: +91 70071 31072 | info@softstepscarpets.com
- Categories: ${categories.map(c => c.name).filter(Boolean).join(', ')}
- Collections: ${collections.map(c => c.name).filter(Boolean).join(', ')}
- Materials: ${materials.map(m => m.name).filter(Boolean).join(', ')}

ACTIVE OFFERS:
${offerLines}

VERIFIED PUBLIC CATALOG (${products.length} rugs):
${productLines}`;

    knowledgeCache = { expiresAt: now + KNOWLEDGE_TTL_MS, products, offers, systemInstruction };
    return knowledgeCache;
  } catch (err) {
    console.warn('Knowledge cache refresh failed:', err.message);
    return (
      knowledgeCache ?? {
        expiresAt: now + 60_000,
        products: [],
        offers: [],
        systemInstruction: 'You are Soft Steps Carpets & Rugs AI Concierge (Bhadohi, India). Contact: +91 70071 31072, info@softstepscarpets.com.',
      }
    );
  }
}

function localCatalogReply(query, kb) {
  const q = normalizeQuery(query);
  if (/\b(track|order id|status|receipt)\b/.test(q)) {
    return 'You can track your order anytime using your Order ID (format SSC-YYYYMMDD-XXXXXX) at /orders/track.\n\nTo view saved orders and print receipts, visit /orders.';
  }
  if (/\b(ship|shipping|export|deliver|delivery|international|worldwide|freight)\b/.test(q)) {
    return 'Yes! Soft Steps exports handcrafted rugs from Bhadohi, India to 40+ countries worldwide.\n\n• India delivery: 7–14 business days\n• International insured export: 12–21 business days (with customs documentation)\n\nEnter your international address at /checkout.';
  }
  if (/\b(pay|payment|razorpay|card|upi|checkout)\b/.test(q)) {
    return 'We accept secure online payments via Razorpay Standard Checkout (Cards, UPI, Netbanking, and Wallets). Visit /cart and click Proceed to Checkout.';
  }
  if (/\b(custom|bespoke|size|colour|color|bulk|hotel|hospitality|wholesale|trade)\b/.test(q)) {
    return 'We craft custom sizes, colours, materials, bulk orders, and private-label rugs for homes, designers, and hospitality projects.\n\nShare your requirements at /custom-requirement or send a quick message at /enquiries.';
  }
  if (/\b(contact|phone|call|email|whatsapp|location|bhadohi)\b/.test(q)) {
    return 'Soft Steps Carpets & Rugs — Bhadohi, Uttar Pradesh, India\n• Phone / WhatsApp: +91 70071 31072\n• Email: info@softstepscarpets.com\n• Enquiry form: /enquiries';
  }
  if (/\b(offer|sale|discount|promo|deal)\b/.test(q)) {
    return kb.offers.length
      ? `Active offers right now:\n${kb.offers.map(o => `• ${o.name}: ${o.discount_value}${o.discount_type === 'percent' ? '%' : ' INR'} off`).join('\n')}\n\nExplore at /shop.`
      : 'Browse current pricing at /shop or ask about trade/bulk pricing at /custom-requirement.';
  }

  const tokens = q.split(' ').filter(w => w.length >= 3 && !['the', 'and', 'for', 'show', 'rug', 'rugs', 'carpet', 'carpets', 'have', 'you', 'any', 'what', 'can', 'find'].includes(w));
  const matches = tokens.length
    ? kb.products.filter(p => {
        const hay = `${p.name ?? ''} ${p.category?.name ?? ''} ${p.material?.name ?? ''} ${p.primary_color ?? ''} ${p.product_code ?? ''}`.toLowerCase();
        return tokens.some(tok => hay.includes(tok));
      })
    : [];
  const picks = (matches.length ? matches : kb.products).slice(0, 4);
  if (picks.length) {
    const header = matches.length ? 'Here are matching rugs from our live catalogue:' : 'Here are some popular handcrafted rugs from Bhadohi:';
    const lines = picks.map(p => {
      const price = p.base_price ?? p.specifications?.size_3x5_price;
      return `• ${p.name} (${p.product_code || 'Soft Steps'})${price != null ? ` — ₹${Number(price).toLocaleString('en-IN')}` : ''}\n  /products/${p.slug}`;
    });
    return `${header}\n\n${lines.join('\n')}\n\nBrowse everything at /shop.`;
  }
  return 'Welcome to Soft Steps Carpets & Rugs! Explore /shop, custom sizes at /custom-requirement, or track orders at /orders/track.';
}

// =============================================================================
// Express routes
// =============================================================================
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

app.post('/api/chat', async (req, res) => {
  const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? 'local');
  if (!checkRateLimit(ip)) {
    res.status(429).json({ error: 'Too many messages. Please wait a moment and try again.' });
    return;
  }

  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const prevId =
    typeof req.body?.previous_interaction_id === 'string' && req.body.previous_interaction_id.trim()
      ? req.body.previous_interaction_id.trim()
      : undefined;

  if (!message || message.length > 1000) {
    res.status(400).json({ error: 'Message must be between 1 and 1000 characters.' });
    return;
  }

  const cacheKey = !prevId ? normalizeQuery(message) : '';
  if (cacheKey) {
    const hit = responseCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      res.status(200).json({ reply: hit.reply, source: hit.source, cached: true });
      return;
    }
  }

  const kb = await getKnowledge();
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  const isPlaceholder = !apiKey || /YOUR_API_KEY|replace_with|placeholder/i.test(apiKey);
  const model = process.env['GEMINI_MODEL']?.trim() || 'gemini-4-hydrogen';

  if (!isPlaceholder && apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const interaction = await ai.interactions.create({
        model,
        input: message,
        system_instruction: kb.systemInstruction,
        ...(prevId ? { previous_interaction_id: prevId } : {}),
      });
      const reply = (interaction.output_text ?? '').trim();
      if (reply) {
        if (cacheKey) {
          responseCache.set(cacheKey, { reply, source: 'gemini', expiresAt: Date.now() + RESPONSE_TTL_MS });
        }
        res.status(200).json({
          reply,
          source: 'gemini',
          model,
          interaction_id: interaction.id ?? null,
          cached: false,
          catalog_count: kb.products.length,
        });
        return;
      }
    } catch (err) {
      console.warn('Gemini AI error, falling back to cached catalog assistant:', err?.message ?? err);
    }
  }

  const reply = localCatalogReply(message, kb);
  if (cacheKey) {
    responseCache.set(cacheKey, { reply, source: 'catalog', expiresAt: Date.now() + RESPONSE_TTL_MS });
  }
  res.status(200).json({
    reply,
    source: 'catalog',
    cached: false,
    ai_configured: !isPlaceholder,
    catalog_count: kb.products.length,
  });
});

app.listen(PORT, () => {
  console.log(`Soft Steps API (Razorpay + AI Chat) listening on http://localhost:${PORT}`);
});
