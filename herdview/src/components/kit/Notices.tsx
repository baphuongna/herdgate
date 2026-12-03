/*
 * Kit recipe 19 — Notices: lasting announcements that wait until read (a new version, "you were
 * offline for 2 h", setup steps left), as opposed to the Toaster's short results. Free base:
 * `notification-stack`. Dismissed ids are reported so the caller can remember them.
 */
import { NotificationStack, type Notice } from "@confluence/components/notification-stack/index";
import "@confluence/components/notification-stack/index.css";

export type { Notice };

export type NoticesProps = {
  notices: Notice[];
  onDismiss: (id: string) => void;
  testId?: string;
};

export function Notices({ notices, onDismiss, testId }: NoticesProps) {
  if (notices.length === 0) return null;
  return (
    <div className="hv-notices" data-testid={testId}>
      <NotificationStack notices={notices} onDismiss={(notice) => onDismiss(notice.id)} />
    </div>
  );
}
