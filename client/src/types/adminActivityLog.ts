import type { UserRole } from './User';
export interface AdminStoredActivityLog {
  id:string; timestamp:string|null; userId:string|null; userName:string; role:UserRole|'system';
  action:string; targetId:string|null; targetLabel:string; details:string; result:null;
}
