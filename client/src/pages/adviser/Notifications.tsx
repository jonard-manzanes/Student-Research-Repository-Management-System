import { useCallback, useState } from 'react';
import { StudentEmptyState, StudentPage } from '../../components/student/StudentUI';
import { NotificationFilters, NotificationItem } from '../../components/student/NotificationUI';
import { Button, Card, ErrorState, LoadingState } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { getAdviserDashboard } from '../../services/adviserReviewService';
import { filterStudentUpdates } from '../../utils/studentNotifications';
import type { NotificationFilter, StudentDashboardData } from '../../types/studentManuscript';

export default function AdviserNotifications() {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getAdviserDashboard(token, signal), [token]);
  const { data, isLoading, error, refresh } = useStudentResource(load);
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const recordedUpdates: StudentDashboardData['updates'] = (data?.manuscripts ?? []).map(manuscript => ({
    event_id: 'submission-' + manuscript.id, manuscript_id: manuscript.id, title: manuscript.title,
    description: 'Manuscript awaiting adviser review', created_at: manuscript.version_created_at || manuscript.submitted_at, is_read: null,
  })).sort((a, b) => (Date.parse(b.created_at || '') || 0) - (Date.parse(a.created_at || '') || 0));
  const updates = filterStudentUpdates(recordedUpdates, filter);
  return <StudentPage title="Notifications" description="Follow manuscript feedback and recent updates in one place.">
    <Card className="student-section student-notification-center">
      <div className="notification-center-header">
        {!isLoading && !error && data && <p className="notification-result-count" role="status">{updates.length} {updates.length === 1 ? 'notification' : 'notifications'}</p>}
        <NotificationFilters value={filter} onChange={setFilter} />
      </div>
      {isLoading ? <LoadingState label="Loading your notifications" /> : error ? <><ErrorState title="Could not load notifications" description={error} /><Button onClick={refresh}>Try again</Button></> : <>
        <p className="notification-source-note">Review queue updates. Read status is not recorded for these updates.</p>
        {!updates.length ? <StudentEmptyState title={filter === 'all' ? 'No recent notifications' : 'No ' + filter + ' notifications'}>No matching updates were returned in your review queue.</StudentEmptyState> :
          <ul className="student-notification-list">{updates.map(update => <li key={update.event_id}>
            <NotificationItem update={update} destination={'/adviser/reviews/' + update.manuscript_id} />
          </li>)}</ul>}
      </>}
    </Card>
  </StudentPage>;
}
