export interface PreservationRecord {
  id:string;manuscript_id:number;version_number:number;file_name:string;title:string;source_type:string;
  manuscript_status:string;current_version:number;archived_at:string|null;file_size_bytes:number|null;
  checked_at:string|null;integrity_status:string;can_archive:boolean;
}
export interface PreservationBackup {
  id:string;status:string;started_at:string;completed_at:string|null;file_count:number;size_bytes:number;error_message:string|null;
}
export interface PreservationData {records:PreservationRecord[];backups:PreservationBackup[]}
