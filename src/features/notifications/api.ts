import type { ExportWorkItem } from '../../domain/entities/models';

export interface NotificationJobSummary {
  taskId: string;
  title: string;
  kind: 'task' | 'reminder';
  scheduledFor: string;
  status: 'scheduled' | 'sending' | 'sent' | 'retrying' | 'failed';
  attempts: number;
  lastError: string | null;
  sentAt: string | null;
}

export interface NotificationServiceStatus {
  configured: boolean;
  templateConfigured: boolean;
  mode: 'template' | 'freeform';
  scheduled: number;
  retrying: number;
  failed: number;
  sent: number;
  jobs: NotificationJobSummary[];
}

interface NotificationInput {
  taskId: string;
  title: string;
  kind: 'task' | 'reminder';
  scheduledFor: string;
}

const headers = {
  'Content-Type': 'application/json',
  'x-bandwidth-client': 'local',
};

export async function getNotificationStatus(): Promise<NotificationServiceStatus> {
  return request<NotificationServiceStatus>('/api/notifications/status');
}

export async function scheduleNotification(item: ExportWorkItem): Promise<void> {
  const input = notificationInput(item);
  if (!input) throw new Error('Choose a notification date and time.');
  await request('/api/notifications/schedule', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function cancelNotification(taskId: string): Promise<void> {
  await request(`/api/notifications/${encodeURIComponent(taskId)}`, { method: 'DELETE' });
}

export async function syncNotifications(items: ExportWorkItem[]): Promise<void> {
  const inputs = items.flatMap((item) => {
    const input = notificationInput(item);
    return input ? [input] : [];
  });
  await request('/api/notifications/sync', {
    method: 'POST',
    body: JSON.stringify(inputs),
  });
}

export async function sendTestNotification(): Promise<void> {
  await request('/api/notifications/test', { method: 'POST' });
}

function notificationInput(item: ExportWorkItem): NotificationInput | null {
  if (!item.whatsappNotification.enabled || !item.whatsappNotification.scheduledFor) return null;
  if (['completed', 'archived'].includes(item.status)) return null;
  return {
    taskId: item.id,
    title: item.title,
    kind: item.kind,
    scheduledFor: item.whatsappNotification.scheduledFor,
  };
}

async function request<T = void>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, headers: { ...headers, ...init.headers } });
  } catch {
    throw new Error('The local notification service is not running.');
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
    throw new Error(
      typeof body?.error === 'string'
        ? body.error
        : `The notification service returned HTTP ${response.status}.`,
    );
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
