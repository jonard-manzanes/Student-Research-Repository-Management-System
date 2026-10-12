import type { HeadAnalyticsData, HeadAdviserWorkload, HeadChartRow } from './headWorkspace';

export type DepartmentAnalyticsData = Omit<HeadAnalyticsData, 'adviserWorkload'> & {
  overview: { totalManuscripts: number; approvalRate: number | null; revisionRate: number | null; averageReviewHours: number | null; timedReviews: number };
  byDomain: HeadChartRow[];
  unclassified: { id: number; title: string }[];
  adviserWorkload: (HeadAdviserWorkload & { completedReviews: number; averageReviewHours: number | null })[];
  usage: { views: number; downloads: number; mostViewed: HeadChartRow[]; mostDownloaded: HeadChartRow[]; byMonth: { label: string; views: number; downloads: number }[] };
};
