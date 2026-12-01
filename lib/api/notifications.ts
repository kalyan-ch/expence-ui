import { apiFetch } from './client';

export interface NotificationStatus {
  /** A Discord webhook is set. */
  enabled: boolean;
  /** Spring cron: second minute hour day month weekday. */
  cron: string;
  zone: string;
  /** Bills due within this many days make the digest. */
  leadDays: number;
}

export function getNotificationStatus(): Promise<NotificationStatus> {
  return apiFetch<NotificationStatus>('/notifications/status');
}

export function sendTestNotification(): Promise<void> {
  return apiFetch<void>('/notifications/test', { method: 'POST' });
}

export function sendDigestNow(): Promise<void> {
  return apiFetch<void>('/notifications/digest', { method: 'POST' });
}
