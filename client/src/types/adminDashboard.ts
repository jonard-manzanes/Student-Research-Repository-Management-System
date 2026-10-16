import type { UserRole } from './User';

export interface AdminDashboardData {
  stats: { totalUsers: number; activeUsers: number; totalManuscripts: number; approved: number; inWorkflow: number; pendingIssues: number };
  byDepartment: { label: string; count: number }[];
  byYear: { label: string; count: number }[];
  logs: { id: number; action: string; targetLabel: string | null; timestamp: string | null; userName: string; role: UserRole | 'system' }[];
}
