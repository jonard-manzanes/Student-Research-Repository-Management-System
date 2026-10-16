import {API_ORIGIN} from '../config/api';
import {notifyAuthSessionExpired} from '../contexts/sessionEvents';
import {MANUSCRIPTS_CHANGED_EVENT} from './manuscriptService';
import type {PreservationData} from '../types/digitalPreservation';
async function request<T>(token:string|null,path:string,method='GET',signal?:AbortSignal):Promise<T>{
  if(!token)throw new Error('Please sign in again.');
  const response=await fetch(API_ORIGIN+'/api/admin/preservation'+path,{method,signal,cache:'no-store',headers:{Authorization:'Bearer '+token}});
  if(response.status===401)notifyAuthSessionExpired();
  const result=await response.json();
  if(!response.ok||!result.success)throw new Error(result.message||'Preservation request failed.');
  return result.data;
}
export const getPreservation=(token:string|null,signal:AbortSignal)=>request<PreservationData>(token,'','GET',signal);
export const verifyPreservation=(token:string|null,id:string)=>request<{status:string}>(token,`/records/${encodeURIComponent(id)}/verify`,'POST');
export async function archivePreservation(token:string|null,id:string){
  const result=await request(token,`/records/${encodeURIComponent(id)}/archive`,'POST');
  window.dispatchEvent(new Event(MANUSCRIPTS_CHANGED_EVENT));return result;
}
export const runPreservationBackup=(token:string|null)=>request(token,'/backups','POST');
