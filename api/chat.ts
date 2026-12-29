import type { IncomingMessage, ServerResponse } from 'node:http';
import { GoogleGenAI } from '@google/genai';

type MaybeParsedRequest = IncomingMessage & { body?: unknown };

interface PublicProduct {
  product_code?: string | null;
  name?: string | null;
  slug?: string | null;
  base_price?: number | null;
  currency?: string | null;
  primary_color?: string | null;
  specifications?: { size?: string | null; size_3x5_price?: number | string | null } | null;
  category?: { name?: string | null } | null;
  material?: { name?: string | null } | null;
}

const SUPABASE_URL = process.env['SUPABASE_URL']?.trim() || 'https://quunysyiuzjuhytbcpon.supabase.co';
const SUPABASE_KEY =
  process.env['SUPABASE_PUBLISHABLE_KEY']?.trim() ||
  process.env['SUPABASE_ANON_KEY']?.trim() ||
  'sb_publishable_WZ9BRSlja7Ez00frqn0WHg_SzjxL51A';

let cachedContext: { expiresAt: number; prompt: string; products: PublicProduct[] } | null = null;
const replyCache = new Map<string, { reply: string; source: 'gemini' | 'catalog'; expiresAt: number }>();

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

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

async function getKnowledge() {
  if (cachedContext && cachedContext.expiresAt > Date.now()) {
    return cachedContext;
  }

  try {
    const res = await fetch(
      `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/products?select=product_code,name,slug,base_price,currency,primary_color,specifications,category:categories(name),material:materials(name)&status=eq.active&verification_status=eq.verified&order=featured.desc,is_best_seller.desc,created_at.desc&limit=80`,
      { headers: { apikey: SUPABASE_KEY }, signal: AbortSignal.timeout(8000) },
    );
    const products = res.ok ? ((await res.json()) as PublicProduct[]) : [];
    const lines = products
      .map(p => {
        const price = p.base_price ?? p.specifications?.size_3x5_price;
        return `- ${p.name} | Code:${p.product_code ?? ''} | Cat:${p.category?.name ?? ''} | Mat:${p.material?.name ?? ''} | Size:${p.specifications?.size ?? 'Standard'} | Price:${price != null ? `${p.currency || 'INR'} ${price}` : 'Ask'} | URL:/products/${p.slug}`;
      })
      .join('\n');

    const prompt = `You are the official AI Rug Concierge for Soft Steps Carpets & Rugs (Bhadohi, Uttar Pradesh, India).
Use ONLY the public info below. Never invent prices/stock or leak internal secrets. Include clickable internal routes (/shop, /products/<slug>, /custom-requirement, /enquiries, /cart, /orders/track).
- Export: 40+ countries worldwide, insured air/sea freight. Delivery: 7–14 days India, 12–21 days international.
- Checkout: Razorpay (Cards, UPI, Netbanking, Wallets) on /cart -> /checkout. Order tracking at /orders/track.
- Contact: +91 70071 31072 | info@softstepscarpets.com
- Custom sizes/colours/bulk/hospitality: /custom-requirement or /enquiries.

PUBLIC CATALOG (${products.length} rugs):
${lines}`;

    cachedContext = { expiresAt: Date.now() + 15 * 60 * 1000, prompt, products };
    return cachedContext;
  } catch {
    return (
      cachedContext ?? {
        expiresAt: Date.now() + 60_000,
        prompt: 'You are Soft Steps Carpets & Rugs AI Concierge (Bhadohi, India). Contact: +91 70071 31072, info@softstepscarpets.com. Shop: /shop, Custom: /custom-requirement, Track: /orders/track.',
        products: [],
      }
    );
  }
}

export default async function handler(req: MaybeParsedRequest, res: ServerResponse): Promise<void> {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      send(res, 405, { error: 'Method not allowed. Use POST.' });
      return;
    }

    let body: Record<string, unknown>;
    try {
      body = await readJsonBody(req);
    } catch {
      send(res, 400, { error: 'Invalid JSON request body.' });
      return;
    }

    const message = typeof body['message'] === 'string' ? body['message'].trim() : '';
    const prevId =
      typeof body['previous_interaction_id'] === 'string' && body['previous_interaction_id'].trim()
        ? body['previous_interaction_id'].trim()
        : undefined;

    if (!message || message.length > 1000) {
      send(res, 400, { error: 'Message must be between 1 and 1000 characters.' });
      return;
    }

    const key = !prevId ? normalize(message) : '';
    if (key) {
      const hit = replyCache.get(key);
      if (hit && hit.expiresAt > Date.now()) {
        send(res, 200, { reply: hit.reply, source: hit.source, cached: true });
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
          system_instruction: kb.prompt,
          ...(prevId ? { previous_interaction_id: prevId } : {}),
        });
        const reply = (interaction.output_text ?? '').trim();
        if (reply) {
          if (key) {
            replyCache.set(key, { reply, source: 'gemini', expiresAt: Date.now() + 10 * 60 * 1000 });
          }
          send(res, 200, {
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
        console.warn('Vercel Gemini chat error:', err instanceof Error ? err.message.slice(0, 150) : 'error');
      }
    }

    const picks = kb.products.slice(0, 4);
    const fallbackReply = picks.length
      ? `Welcome to Soft Steps Carpets & Rugs! Here are a few popular rugs:\n\n${picks
          .map(p => `• ${p.name} (${p.product_code || 'Soft Steps'}) — /products/${p.slug}`)
          .join('\n')}\n\nBrowse /shop, request custom sizes at /custom-requirement, or track orders at /orders/track.`
      : 'Welcome to Soft Steps Carpets & Rugs! Browse /shop, request custom sizes at /custom-requirement, or track orders at /orders/track. Contact: +91 70071 31072.';

    send(res, 200, {
      reply: fallbackReply,
      source: 'catalog',
      cached: false,
      ai_configured: !isPlaceholder,
      catalog_count: kb.products.length,
    });
  } catch (err) {
    console.error('Vercel chat error:', err instanceof Error ? err.message : err);
    send(res, 500, { error: 'Unexpected error while generating reply.' });
  }
}
