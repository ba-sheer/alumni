import { createHmac } from 'node:crypto';
/** Mirrors the sender: hex HMAC-SHA256 over `<timestamp>.<raw body>`. */
export const signWebhook = (secret: string, timestamp: string, raw: Buffer): string =>
  createHmac('sha256', secret).update(`${timestamp}.`).update(raw).digest('hex');
