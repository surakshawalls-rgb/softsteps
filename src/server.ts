import 'dotenv/config';
import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';
import { handleCreateOrder, handleVerifyPayment } from './server/razorpay-service';
import { handleChatRequest } from './server/ai-chat-service';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

/**
 * Razorpay Standard Checkout API endpoints.
 * Credentials are read exclusively from server environment variables (.env).
 * RAZORPAY_KEY_SECRET is never exposed to frontend code.
 */
app.use('/api', express.json({ limit: '100kb' }));

app.post('/api/create-order', async (req, res) => {
  try {
    const result = await handleCreateOrder(req.body ?? {});
    res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Unhandled error in POST /api/create-order:', err);
    res.status(500).json({ error: 'Unexpected error while creating payment order.' });
  }
});

app.post('/api/verify-payment', (req, res) => {
  try {
    const result = handleVerifyPayment(req.body ?? {});
    res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Unhandled error in POST /api/verify-payment:', err);
    res.status(500).json({ verified: false, error: 'Unexpected error while verifying payment.' });
  }
});

app.post('/api/chat', async (req, res) => {
  try {
    const clientIp = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? 'local');
    const result = await handleChatRequest({
      ...(req.body ?? {}),
      clientIp,
    });
    res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Unhandled error in POST /api/chat:', err);
    res.status(500).json({ error: 'Unexpected error while generating reply.' });
  }
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
