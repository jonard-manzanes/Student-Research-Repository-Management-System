import { useCallback, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { StudentEmptyState, StudentPage } from './StudentUI';
import { NotificationFilters, NotificationItem } from './NotificationUI';
import { HeadPaginationControls } from '../workspace/HeadUI';
import { Button, Card, ErrorState, LoadingState } from '../ui';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { getUserNotifications, markUserNotificationsRead } from '../../services/userNotificationService';

export function UserNotificationsPage({ role }: { role: 'student' | 'adviser' }) {
  const { token } = useAuth();
  const [params, setParams] = useSearchParams();
  const state = params.get('state');
  const filter = state === 'read' || state === 'unread' ? state : 'all';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const pageSize = role === 'student' ? ([5,7,10,25,50].includes(Number(params.get('pageSize'))) ? Number(params.get('pageSize')) : 7) : 10;
  const load = useCallback((signal: AbortSignal) => getUserNotifications(token, filter, page, signal, pageSize), [token, filter, page, pageSize]);
  const { data, isLoading, error, refresh } = useStudentResource(load);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const marking = useRef(false);
  function update(name: string, value: string | number) {
    const next = new URLSearchParams(params); next.set(name, String(value));
    if (name !== 'page') next.delete('page');
    setParams(next, { replace: true });
  }
  async function mark(id?: number) {
    if (marking.current) return;
    marking.current = true; setBusy(true); setActionError('');
    try { await markUserNotificationsRead(token, id); if (page > 1) update('page', 1); refresh(); }
    catch (failure) { setActionError(failure instanceof Error ? failure.message : 'Could not update notifications.'); }
    finally { marking.current = false; setBusy(false); }
  }
  return <StudentPage title="Notifications" description="Follow manuscript feedback and recent updates in one place.">
    <Card className="student-section student-notification-center">
      <div className="notification-center-header">
        {!isLoading && !error && data && <p className="notification-result-count" role="status">{data.pagination.total} {data.pagination.total === 1 ? 'notification' : 'notifications'}</p>}
        {role === 'student' && <Button variant="quiet" disabled={busy || !data?.unreadCount} onClick={() => void mark()}>Mark all as read</Button>}
        <NotificationFilters value={filter} disabled={busy} onChange={value => update('state', value)} />
      </div>
      {actionError && <p role="alert">{actionError}</p>}
      {isLoading ? <LoadingState label="Loading your notifications" /> : error ? <><ErrorState title="Could not load notifications" description={error} /><Button onClick={refresh}>Try again</Button></> : !data?.items.length ?
        <StudentEmptyState title={filter === 'all' ? 'No recent notifications' : 'No ' + filter + ' notifications'}>No matching notifications were returned.</StudentEmptyState> : <>
          <ul className="student-notification-list">{data.items.map(item => <li key={item.event_id}>
            <NotificationItem update={item} manuscriptTitle={item.manuscript_title || undefined} destination={item.manuscript_id ? '/' + role + (role === 'student' ? '/manuscripts/' : '/reviews/') + item.manuscript_id : null}>
              {item.is_read === 0 && <Button variant="quiet" size="sm" disabled={busy} onClick={() => void mark(item.id)}>Mark as read</Button>}
            </NotificationItem>
          </li>)}</ul>
        </>}
      {!isLoading && !error && data && <HeadPaginationControls id={role+'-notifications'} noun="notifications" pagination={data.pagination} onPage={value => update('page', value)} onPageSize={role === 'student' ? value => update('pageSize', value) : undefined} />}
    </Card>
  </StudentPage>;
}
