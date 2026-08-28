import { format } from 'date-fns';
import { useCallback, useEffect, useState } from 'react';

import styles from '../../components/planner.module.css';
import {
  getNotificationStatus,
  sendTestNotification,
  syncNotifications,
  type NotificationServiceStatus,
} from './api';
import { usePlannerStore } from '../../store/usePlannerStore';

export function NotificationSettings() {
  const data = usePlannerStore((state) => state.data);
  const [status, setStatus] = useState<NotificationServiceStatus | null>(null);
  const [message, setMessage] = useState('Checking the local notification service…');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const next = await getNotificationStatus();
      setStatus(next);
      setMessage(
        next.configured
          ? 'The notification service is connected.'
          : 'The service is running, but Twilio setup is incomplete.',
      );
    } catch (error) {
      setStatus(null);
      setMessage(
        error instanceof Error ? error.message : 'The notification service is unavailable.',
      );
    }
  }, []);

  useEffect(() => {
    let active = true;
    void getNotificationStatus()
      .then((next) => {
        if (!active) return;
        setStatus(next);
        setMessage(
          next.configured
            ? 'The notification service is connected.'
            : 'The service is running, but Twilio setup is incomplete.',
        );
      })
      .catch((error: unknown) => {
        if (!active) return;
        setStatus(null);
        setMessage(
          error instanceof Error ? error.message : 'The notification service is unavailable.',
        );
      });
    return () => {
      active = false;
    };
  }, []);

  const reconcile = async () => {
    if (!data) return;
    setBusy(true);
    try {
      await syncNotifications(data.tasks);
      await refresh();
      setMessage('The notification queue now matches your planner.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The queue could not be synchronized.');
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    try {
      await sendTestNotification();
      setMessage('Test message sent. Check WhatsApp.');
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The test message could not be sent.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={`${styles.card} ${styles.padded}`} aria-labelledby="whatsapp-heading">
      <h2 id="whatsapp-heading">WhatsApp notifications</h2>
      <p className={styles.quiet}>
        Notifications are off by default. Turn one on while creating or editing a task or reminder.
      </p>
      <p role="status">{message}</p>
      {status && (
        <>
          <p>
            <strong>{status.configured ? 'Configured' : 'Setup needed'}</strong>
            {' · '}
            {status.templateConfigured ? 'Approved template mode' : 'Free-form sandbox mode'}
            {' · '}
            {status.scheduled + status.retrying} pending
          </p>
          {!status.templateConfigured && (
            <p className={styles.quiet}>
              Free-form WhatsApp messages normally require an active 24-hour conversation window.
              Add an approved Twilio Content SID for dependable scheduled notifications.
            </p>
          )}
          {status.jobs.length > 0 && (
            <div className={styles.section}>
              <h3>Local queue</h3>
              {status.jobs.slice(0, 10).map((job) => (
                <div className={styles.blockRow} key={job.taskId}>
                  <span>{job.title}</span>
                  <span>{format(new Date(job.scheduledFor), 'MMM d, h:mm a')}</span>
                  <span>{job.status}</span>
                  {job.lastError && <small className={styles.quiet}>{job.lastError}</small>}
                </div>
              ))}
            </div>
          )}
        </>
      )}
      <div className={styles.buttonRow}>
        <button className={styles.button} disabled={busy} onClick={() => void refresh()}>
          Refresh status
        </button>
        <button className={styles.button} disabled={busy || !data} onClick={() => void reconcile()}>
          Sync queue
        </button>
        <button
          className={styles.primaryButton}
          disabled={busy || !status?.configured}
          onClick={() => void test()}
        >
          Send test message
        </button>
      </div>
    </section>
  );
}
