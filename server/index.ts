import path from 'node:path';
import dotenv from 'dotenv';
import { createNotificationApp } from './app';
import { NotificationQueue, sendWhatsApp, type TwilioConfig } from './notifications';

dotenv.config({ quiet: true });

const twilio = loadTwilioConfig();
const storePath =
  process.env.NOTIFICATION_STORE_PATH ||
  path.resolve(process.cwd(), '.bandwidth-notifications.json');
const queue = new NotificationQueue(storePath, async (job) => {
  if (!twilio) throw new Error('Twilio environment variables are incomplete.');
  await sendWhatsApp(twilio, job);
});
await queue.initialize();
const initialProcessing = setTimeout(() => {
  void queue.processDue();
  const interval = setInterval(() => void queue.processDue(), 15_000);
  interval.unref();
}, 60_000);
initialProcessing.unref();

const port = numberEnv(process.env.NOTIFICATION_PORT, 8787);
const server = createNotificationApp(queue, twilio).listen(port, '127.0.0.1', () => {
  process.stdout.write(`Bandwidth notification service: http://127.0.0.1:${port}\n`);
  process.stdout.write(
    twilio
      ? `Twilio configured (${twilio.contentSid ? 'template' : 'freeform'} mode).\n`
      : 'Twilio is not configured; add the required .env values.\n',
  );
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}

function loadTwilioConfig(): TwilioConfig | null {
  const accountSid = process.env.TWILIO_ACCOUNT_SID || process.env.SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN || process.env.CLIENT_SECRET;
  const from = process.env.WHATSAPP_FROM || 'whatsapp:+14155238886';
  const to = process.env.WHATSAPP_TO;
  if (!accountSid || !authToken || !to) return null;
  return { accountSid, authToken, from, to, contentSid: process.env.TWILIO_CONTENT_SID || null };
}

function numberEnv(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed < 65_536 ? parsed : fallback;
}
