import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { NotificationFilter, StudentDashboardData } from '../../types/studentManuscript';
import { formatNotificationTimestamp, studentNotificationContent } from '../../utils/studentNotifications';
import '../../pages/student/notifications.css';

export function NotificationFilters({ value, onChange, disabled = false }: { value: string; onChange: (value: NotificationFilter) => void; disabled?: boolean }) {
  return <div className="student-filter-bar notification-filters" role="group" aria-label="Notification filters">
    {(['all', 'unread', 'read'] as const).map(filter => <button key={filter} type="button"
      className={'student-filter-button ' + (value === filter ? 'student-filter-selected' : '')}
      disabled={disabled} aria-pressed={value === filter} onClick={() => onChange(filter)}>{filter[0].toUpperCase() + filter.slice(1)}</button>)}
  </div>;
}

export function NotificationItem({ update, destination, manuscriptTitle, children }: {
  update: StudentDashboardData['updates'][number]; destination: string | null; manuscriptTitle?: string; children?: ReactNode;
}) {
  const content = studentNotificationContent(update, manuscriptTitle);
  return <article className={'student-notification-item ' + (update.is_read === 0 ? 'notification-unread' : '')}>
    <div className="notification-content"><div className="notification-heading"><h3>
      {update.is_read === 0 && <span className="notification-unread-dot"><span className="sr-only">Unread: </span></span>}
      {destination ? <Link className="notification-row-link" to={destination}>{content.title}</Link> : content.title}
    </h3></div>
    {content.description && <p className="notification-description">{content.description}</p>}
    {content.relatedTitle && <p className="notification-manuscript-title" title={content.relatedTitle}>{content.relatedTitle}</p>}
    </div>
    <div className="notification-metadata">
      <span className="notification-timestamp">{formatNotificationTimestamp(update.created_at)}</span>
      {children}
    </div>
  </article>;
}
