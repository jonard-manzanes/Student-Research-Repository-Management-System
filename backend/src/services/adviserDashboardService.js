const dashboardModel = require('../models/adviserDashboardModel');
const reviewModel = require('../models/adviserReviewModel');

async function dashboard(adviserId) {
  return dashboardModel.readSnapshot(async connection => {
    await dashboardModel.assertActiveAdviser(adviserId, connection);
    const summary = await dashboardModel.summary(adviserId, connection);
    const manuscripts = (await reviewModel.listForAdviser(adviserId, connection)).map(row => ({
      ...row,
      review_date: row.current_version > 1 ? row.version_created_at : row.submitted_at,
      review_date_kind: row.current_version > 1 ? 'uploaded' : 'submitted',
    }));
    manuscripts.sort((a, b) => new Date(a.review_date || 0).getTime() - new Date(b.review_date || 0).getTime() || a.id - b.id);
    const recentlyApproved = await dashboardModel.recentlyApproved(adviserId, connection);
    const recentActivity = await dashboardModel.recentActivity(adviserId, connection);
    return { summary, manuscripts, recentlyApproved, recentActivity };
  });
}

module.exports = { dashboard };
