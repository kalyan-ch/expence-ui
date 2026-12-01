'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { ErrorBanner } from '../../../components/ErrorBanner';
import { PageHeader } from '../../../components/PageHeader';
import { getNotificationStatus, sendDigestNow, sendTestNotification } from '../../../lib/api/notifications';
import { describeCron } from '../../../lib/format';

const buttonClass =
  'rounded border border-black/20 px-3 py-2 text-sm hover:bg-black/5 disabled:opacity-50 dark:border-white/25 dark:hover:bg-white/10';

/** The Discord bill reminders: whether they're connected, when they go out, and buttons to try them. */
export default function NotificationsPage() {
  const status = useQuery({ queryKey: ['notifications', 'status'], queryFn: getNotificationStatus });
  const test = useMutation({ mutationFn: sendTestNotification });
  const digest = useMutation({ mutationFn: sendDigestNow });
  const s = status.data;

  return (
    <section className="space-y-4 text-sm">
      <PageHeader title="Notifications" />
      {status.error && <ErrorBanner error={status.error} />}
      {s && (
        <div className="space-y-4 rounded-lg border border-black/10 p-4 dark:border-white/15">
          <p>
            <span className={`mr-2 inline-block size-2.5 rounded-full ${s.enabled ? 'bg-emerald-500' : 'bg-black/30 dark:bg-white/30'}`} aria-hidden />
            <strong>{s.enabled ? 'Discord is connected.' : 'Discord is not set up.'}</strong>
          </p>
          {s.enabled ? (
            <p className="opacity-80">
              A digest of bills that are overdue, due today or due in the next {s.leadDays} days goes out {describeCron(s.cron)} ({s.zone}),
              while the API is running. Bills with a scheduled date are left out until they&apos;re overdue.
            </p>
          ) : (
            <p className="opacity-80">
              Create a webhook in your Discord channel (Edit Channel → Integrations → Webhooks → New Webhook → Copy Webhook URL), put it in{' '}
              <code>expence-api/.env</code> as <code>DISCORD_WEBHOOK_URL=…</code>, and restart the API.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button onClick={() => test.mutate()} disabled={!s.enabled || test.isPending} className={buttonClass}>
              Send a test message
            </button>
            <button onClick={() => digest.mutate()} disabled={!s.enabled || digest.isPending} className={buttonClass}>
              Send today&apos;s digest now
            </button>
          </div>
          {(test.isSuccess || digest.isSuccess) && <p role="status">Sent. Check your Discord channel.</p>}
          {(test.error ?? digest.error) && <ErrorBanner error={(test.error ?? digest.error)!} />}
        </div>
      )}
    </section>
  );
}
