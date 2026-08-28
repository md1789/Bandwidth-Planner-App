// @vitest-environment node

import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';

import { createNotificationApp } from './app';
import {
  NotificationQueue,
  sendWhatsApp,
  type NotificationJob,
  type TwilioConfig,
} from './notifications';

const input = {
  taskId: 'task-1',
  title: 'Book the appointment',
  kind: 'task' as const,
  scheduledFor: '2026-08-27T14:00:00.000Z',
};

describe('local notification queue', () => {
  let directory = '';
  let filePath = '';

  beforeEach(async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), 'bandwidth-notifications-'));
    filePath = path.join(directory, 'queue.json');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('persists, delivers, and records a due notification', async () => {
    const sent: NotificationJob[] = [];
    const queue = new NotificationQueue(
      filePath,
      (job) => {
        sent.push(job);
        return Promise.resolve();
      },
      () => new Date('2026-08-27T14:01:00.000Z'),
    );
    await queue.initialize();
    await queue.upsert(input);
    await queue.processDue();

    expect(sent).toHaveLength(1);
    expect(queue.list()[0]).toMatchObject({ status: 'sent', attempts: 1 });
    expect(JSON.parse(await readFile(filePath, 'utf8'))).toMatchObject([
      { taskId: 'task-1', status: 'sent' },
    ]);
  });

  it('retries without losing the job and supports cancellation', async () => {
    const queue = new NotificationQueue(
      filePath,
      () => Promise.reject(new Error('Temporary Twilio failure')),
      () => new Date('2026-08-27T14:01:00.000Z'),
    );
    await queue.initialize();
    await queue.upsert(input);
    await queue.processDue();
    expect(queue.list()[0]).toMatchObject({ status: 'retrying', attempts: 1 });
    await queue.cancel(input.taskId);
    expect(queue.list()).toEqual([]);
  });

  it('reconciles queued jobs with the planner and protects the local API', async () => {
    const queue = new NotificationQueue(filePath, () => Promise.resolve());
    await queue.initialize();
    const app = createNotificationApp(queue, null);

    await request(app).post('/api/notifications/schedule').send(input).expect(403);
    await request(app)
      .post('/api/notifications/schedule')
      .set('x-bandwidth-client', 'local')
      .send(input)
      .expect(201);
    const status = await request(app)
      .get('/api/notifications/status')
      .set('x-bandwidth-client', 'local')
      .expect(200);
    expect(status.body).toMatchObject({ configured: false, scheduled: 1 });
    await request(app)
      .post('/api/notifications/sync')
      .set('x-bandwidth-client', 'local')
      .send([])
      .expect(204);
    expect(queue.list()).toEqual([]);
  });
});

describe('Twilio WhatsApp request', () => {
  it('uses WhatsApp addresses, an approved content template, and Basic authentication', async () => {
    const config: TwilioConfig = {
      accountSid: 'AC_test_account',
      authToken: 'test_auth_token',
      from: '+14155550100',
      to: '+14155550101',
      contentSid: 'HX_test_content',
    };
    const fetcher = vi.fn<typeof fetch>(() => Promise.resolve(new Response('{}', { status: 201 })));
    await sendWhatsApp(config, job(input), fetcher);

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toContain('/Accounts/AC_test_account/Messages.json');
    expect(init?.headers).toMatchObject({
      Authorization: `Basic ${Buffer.from('AC_test_account:test_auth_token').toString('base64')}`,
    });
    const body = init?.body as URLSearchParams;
    expect(body.get('From')).toBe('whatsapp:+14155550100');
    expect(body.get('To')).toBe('whatsapp:+14155550101');
    expect(body.get('ContentSid')).toBe('HX_test_content');
    expect(body.get('Body')).toBeNull();
  });
});

function job(value: typeof input): NotificationJob {
  return {
    ...value,
    status: 'sending',
    attempts: 1,
    nextAttemptAt: value.scheduledFor,
    lastError: null,
    sentAt: null,
    updatedAt: value.scheduledFor,
  };
}
