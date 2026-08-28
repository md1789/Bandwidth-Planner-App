import path from 'node:path';
import express from 'express';
import type { NotificationInput, NotificationQueue, TwilioConfig } from './notifications';
import { notificationInputSchema, sendWhatsApp } from './notifications';
import { z } from 'zod';

export function createNotificationApp(queue: NotificationQueue, config: TwilioConfig | null) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/notifications', (request, response, next) => {
    if (request.get('x-bandwidth-client') !== 'local')
      return response.status(403).json({ error: 'Local client header required.' });
    next();
  });
  app.get('/api/notifications/status', (_request, response) =>
    response.json({
      ...queue.status(Boolean(config), Boolean(config?.contentSid)),
      jobs: queue.list().map(publicJob),
    }),
  );
  app.post('/api/notifications/schedule', async (request, response, next) => {
    try {
      const job = await queue.upsert(notificationInputSchema.parse(request.body));
      response.status(201).json(publicJob(job));
    } catch (error) {
      next(error);
    }
  });
  app.post('/api/notifications/sync', async (request, response, next) => {
    try {
      const jobs = z.array(notificationInputSchema).parse(request.body);
      await queue.sync(jobs);
      await queue.processDue();
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  });
  app.delete('/api/notifications/:taskId', async (request, response, next) => {
    try {
      await queue.cancel(request.params.taskId);
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  });
  app.post('/api/notifications/test', async (_request, response, next) => {
    try {
      if (!config)
        return response.status(503).json({ error: 'Twilio environment variables are incomplete.' });
      const now = new Date();
      await sendWhatsApp(config, {
        taskId: 'test',
        title: 'Your Bandwidth WhatsApp connection is working.',
        kind: 'reminder',
        scheduledFor: now.toISOString(),
        status: 'sending',
        attempts: 1,
        nextAttemptAt: now.toISOString(),
        lastError: null,
        sentAt: null,
        updatedAt: now.toISOString(),
      });
      return response.json({ sent: true });
    } catch (error) {
      return next(error);
    }
  });
  const dist = path.resolve(process.cwd(), 'dist');
  app.use(express.static(dist));
  app.use((request, response, next) => {
    if (request.method === 'GET' && !request.path.startsWith('/api/'))
      return response.sendFile(path.join(dist, 'index.html'));
    return next();
  });
  app.use(
    (
      error: unknown,
      _request: express.Request,
      response: express.Response,
      next: express.NextFunction,
    ) => {
      void next;
      if (error instanceof z.ZodError)
        return response.status(400).json({
          error: 'Invalid notification request.',
          problems: error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        });
      const message = error instanceof Error ? error.message : 'Notification service error.';
      return response.status(500).json({ error: message });
    },
  );
  return app;
}

function publicJob(
  job: NotificationInput & {
    status?: string;
    attempts?: number;
    lastError?: string | null;
    sentAt?: string | null;
  },
) {
  return {
    taskId: job.taskId,
    title: job.title,
    kind: job.kind,
    scheduledFor: job.scheduledFor,
    status: job.status ?? 'scheduled',
    attempts: job.attempts ?? 0,
    lastError: job.lastError ?? null,
    sentAt: job.sentAt ?? null,
  };
}
