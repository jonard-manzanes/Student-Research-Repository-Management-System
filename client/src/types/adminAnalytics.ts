export interface AnalyticsFilters { departmentId: string; programId: string; academicYear: string; semester: string; status: string; from: string; to: string }
export const emptyAnalyticsFilters: AnalyticsFilters = { departmentId:'',programId:'',academicYear:'',semester:'',status:'',from:'',to:'' };
export interface AnalyticsRow {
  id: number; name: string; departmentId: number | null; programs: number; students: number; advisers: number; heads: number;
  submitted: number; approved: number; pending: number; returned: number; approvalRate: number;
}
export interface ChartPoint { label: string; count: number }
export interface AnalyticsOptions {
  departments: {id:number;name:string}[];
  programs: {id:number;name:string;department_id:number}[];
  academicYears: string[]; semesters: string[]; periods: {academic_year:string;semester:string}[];
}
export interface AdminAnalyticsData {
  summary: Record<'departments'|'programs'|'students'|'advisers'|'heads'|'submitted'|'approved'|'pending'|'returned',number>;
  departments: AnalyticsRow[]; programs: AnalyticsRow[];
  charts: {statuses:ChartPoint[];monthly:ChartPoint[];yearly:ChartPoint[]}; academicPeriods:ChartPoint[];
  options: AnalyticsOptions; generatedAt:string; notes:string[]; unassigned:{manuscripts:number;programs:number};
}
export interface AdminGeneratedReport {
  id:string;type:string;reportTitle:string;generatedAt:string;expiresAt:string;
  filters:[string,string][];summary:{label:string;value:number}[];
  sections:{title:string;columns:string[];rows:(string|number)[][]}[];notes:string[];
}
export const adminReportTypes = [
  {value:'institution',label:'Institution-wide research report'}, {value:'department',label:'Department performance report'},
  {value:'program',label:'Program research output report'}, {value:'people',label:'Student and adviser statistics report'},
  {value:'status',label:'Manuscript status report'}, {value:'period',label:'Academic period report'},
];
export const manuscriptStatusLabels: Record<string,string> = {
  submitted:'Submitted',under_adviser_review:'Under adviser review',revision_required:'Revision required',adviser_approved:'Adviser approved',
  under_department_head_review:'Under department head review',department_head_revision_required:'Department head revision required',
  approved:'Approved',archived:'Archived',rejected:'Rejected',pending_verification:'Pending verification',repository_verified:'Repository verified',
};
