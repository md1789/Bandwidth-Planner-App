import { promises as fs } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

export const notificationInputSchema = z.object({
  taskId: z.string().min(1).max(200),
  title: z.string().trim().min(1).max(500),
  kind: z.enum(['task', 'reminder']),
  scheduledFor: z.iso.datetime(),
});

export type NotificationInput = z.infer<typeof notificationInputSchema>;
export type NotificationStatus = 'scheduled' | 'sending' | 'sent' | 'retrying' | 'failed';

export interface NotificationJob extends NotificationInput {
  status: NotificationStatus;
  attempts: number;
  nextAttemptAt: string;
  lastError: string | null;
  sentAt: string | null;
  updatedAt: string;
}

export interface TwilioConfig {
  accountSid: string;
  authToken: string;
  from: string;
  to: string;
  contentSid: string | null;
}

export interface NotificationServiceStatus {
  configured: boolean;
  templateConfigured: boolean;
  mode: 'template' | 'freeform';
  scheduled: number;
  retrying: number;
  failed: number;
  sent: number;
}

type Sender = (job: NotificationJob) => Promise<void>;

export class NotificationQueue {
  private jobs: NotificationJob[] = [];
  private processing = false;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(
    private readonly filePath: string,
    private readonly sender: Sender,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async initialize(): Promise<void> {
    try {
      const raw: unknown = JSON.parse(await fs.readFile(this.filePath, 'utf8'));
      this.jobs = z.array(notificationJobSchema).parse(raw);
    } catch (error) {
      const missing = error instanceof Error && 'code' in error && error.code === 'ENOENT';
      if (!missing) await this.persist([]);
      this.jobs = [];
    }
  }

  list(): NotificationJob[] {
    return structuredClone(this.jobs).sort((left, right) =>
      left.scheduledFor.localeCompare(right.scheduledFor),
    );
  }

  status(configured: boolean, templateConfigured: boolean): NotificationServiceStatus {
    return {
      configured,
      templateConfigured,
      mode: templateConfigured ? 'template' : 'freeform',
      scheduled: this.jobs.filter((job) => job.status === 'scheduled').length,
      retrying: this.jobs.filter((job) => job.status === 'retrying').length,
      failed: this.jobs.filter((job) => job.status === 'failed').length,
      sent: this.jobs.filter((job) => job.status === 'sent').length,
    };
  }

  async upsert(input: NotificationInput): Promise<NotificationJob> {
    const valid = notificationInputSchema.parse(input);
    const timestamp = this.now().toISOString();
    const job: NotificationJob = {
      ...valid,
      status: 'scheduled',
      attempts: 0,
      nextAttemptAt: valid.scheduledFor,
      lastError: null,
      sentAt: null,
      updatedAt: timestamp,
    };
    this.jobs = this.jobs.filter((candidate) => candidate.taskId !== valid.taskId);
    this.jobs.push(job);
    await this.persist();
    return structuredClone(job);
  }

  async cancel(taskId: string): Promise<void> {
    this.jobs = this.jobs.filter((job) => job.taskId !== taskId);
    await this.persist();
  }

  async sync(inputs: NotificationInput[]): Promise<void> {
    const valid = z.array(notificationInputSchema).parse(inputs);
    const incoming = new Set(valid.map((input) => input.taskId));
    this.jobs = this.jobs.filter((job) => job.status === 'sent' || incoming.has(job.taskId));
    for (const input of valid) {
      const existing = this.jobs.find((job) => job.taskId === input.taskId);
      if (
        !existing ||
        existing.scheduledFor !== input.scheduledFor ||
        existing.title !== input.title
      ) {
        await this.upsert(input);
      }
    }
    await this.persist();
  }

  async processDue(): Promise<void> {
    if (this.processing) return;
    this.processing = true;
    try {
      const nowIso = this.now().toISOString();
      const due = this.jobs.filter(
        (job) => ['scheduled', 'retrying'].includes(job.status) && job.nextAttemptAt <= nowIso,
      );
      for (const job of due) await this.deliver(job);
    } finally {
      this.processing = false;
    }
  }

  private async deliver(job: NotificationJob): Promise<void> {
    job.status = 'sending';
    job.attempts += 1;
    job.updatedAt = this.now().toISOString();
    await this.persist();
    try {
      await this.sender(structuredClone(job));
      job.status = 'sent';
      job.sentAt = this.now().toISOString();
      job.lastError = null;
    } catch (error) {
      job.lastError =
        error instanceof Error ? error.message.slice(0, 500) : 'Unknown delivery error';
      if (job.attempts > retryMinutes.length) {
        job.status = 'failed';
      } else {
        job.status = 'retrying';
        job.nextAttemptAt = new Date(
          this.now().getTime() + retryMinutes[job.attempts - 1] * 60_000,
        ).toISOString();
      }
    }
    job.updatedAt = this.now().toISOString();
    await this.persist();
  }

  private async persist(replacement = this.jobs): Promise<void> {
    const snapshot = structuredClone(replacement);
    this.writeChain = this.writeChain
      .catch(() => undefined)
      .then(async () => {
        const directory = path.dirname(this.filePath);
        await fs.mkdir(directory, { recursive: true });
        const temporary = `${this.filePath}.tmp`;
        await fs.writeFile(temporary, JSON.stringify(snapshot, null, 2), 'utf8');
        await fs.rename(temporary, this.filePath);
      });
    await this.writeChain;
  }
}

const retryMinutes = [1, 5, 15, 60, 240];

const notificationJobSchema = notificationInputSchema.extend({
  status: z.enum(['scheduled', 'sending', 'sent', 'retrying', 'failed']),
  attempts: z.number().int().min(0),
  nextAttemptAt: z.iso.datetime(),
  lastError: z.string().nullable(),
  sentAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime(),
});

export async function sendWhatsApp(
  config: TwilioConfig,
  job: NotificationJob,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const form = new URLSearchParams({
    From: whatsappAddress(config.from),
    To: whatsappAddress(config.to),
  });
  if (config.contentSid) {
    form.set('ContentSid', config.contentSid);
    form.set(
      'ContentVariables',
      JSON.stringify({ '1': job.title, '2': formatNotificationTime(job.scheduledFor) }),
    );
  } else {
    form.set(
      'Body',
      `Bandwidth ${job.kind}: ${job.title}\nScheduled for ${formatNotificationTime(job.scheduledFor)}`,
    );
  }
  const response = await fetcher(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.accountSid)}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.accountSid}:${config.authToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form,
    },
  );
  if (!response.ok) {
    const body = z
      .object({ message: z.string().optional(), code: z.number().optional() })
      .safeParse(await response.json().catch(() => null));
    const message = body.success
      ? (body.data.message ?? `Twilio returned HTTP ${response.status}.`)
      : `Twilio returned HTTP ${response.status}.`;
    throw new Error(
      body.success && body.data.code ? `Twilio ${body.data.code}: ${message}` : message,
    );
  }
}

function whatsappAddress(value: string): string {
  return value.startsWith('whatsapp:') ? value : `whatsapp:${value}`;
}

function formatNotificationTime(value: string): string {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  );
}
