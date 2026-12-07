// Readable titles for the action codes the backend writes to activity_logs.
const activityActionTitles: Record<string, string> = {
  user_created: 'User Account Created',
  user_updated: 'User Account Updated',
  user_deleted: 'User Account Deleted',
  adviser_code_generated: 'Adviser Join Code Generated',
  adviser_code_regenerated: 'Adviser Join Code Regenerated',
  adviser_code_revoked: 'Adviser Join Code Revoked',
  adviser_join_requested: 'Adviser Join Requested',
  adviser_join_approved: 'Adviser Join Request Approved',
  adviser_join_rejected: 'Adviser Join Request Rejected',
  adviser_assignment_changed: 'Adviser Assignment Changed',
  adviser_approved: 'Manuscript Approved by Adviser',
  revision_requested: 'Revision Requested by Adviser',
  revision_submitted: 'Revision Submitted',
  revision_deadline_extended: 'Revision Deadline Extended',
  department_head_approved: 'Manuscript Approved by Department Head',
  department_head_revision_requested: 'Revision Requested by Department Head',
  repository_view: 'Research Viewed',
  repository_download: 'Research PDF Downloaded',
  historical_import_created: 'Historical Research Imported',
  historical_metadata_corrected: 'Historical Research Details Corrected',
  historical_document_uploaded: 'Research Document Uploaded',
  historical_evidence_uploaded: 'Supporting Evidence Uploaded',
  historical_import_archived: 'Historical Research Archived',
  preservation_integrity_checked: 'Document Integrity Checked',
  preservation_backup_completed: 'Repository Backup Completed',
  manuscript_archived: 'Manuscript Archived',
};
const acronyms = new Set(['qr', 'pdf', 'id']);

/** Turns an action code such as `historical_import_archived` into a readable title. */
export function formatActivityAction(action: string) {
  const known = activityActionTitles[action];
  if (known) return known;
  // Leave already-readable labels (e.g. mock data) untouched; title-case unknown codes.
  if (!/^[a-z0-9]+(?:[_.-][a-z0-9]+)*$/.test(action)) return action;
  return action.split(/[_.-]/).map(word => acronyms.has(word) ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)).join(' ');
}

type LogPayload = Record<string, unknown>;
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const titleCase = (value: string) => value.replace(/[_-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
const accessLabels: Record<string, string> = { public_metadata: 'public metadata', public_full_text: 'public full-text', restricted: 'restricted' };
function fileSize(bytes: unknown) {
  const size = Number(bytes);
  if (!Number.isFinite(size) || size <= 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  const power = Math.min(Math.floor(Math.log(size) / Math.log(1024)), units.length - 1);
  return `${(size / 1024 ** power).toFixed(power ? 1 : 0)} ${units[power]}`;
}
function authorNames(value: unknown) {
  if (!Array.isArray(value)) return '';
  return value.map(author => {
    if (typeof author === 'string') return author.trim();
    const entry = (author ?? {}) as LogPayload;
    return text(entry.name) || [text(entry.firstName), text(entry.lastName)].filter(Boolean).join(' ');
  }).filter(Boolean).join(', ');
}
function parsePayload(description: string): LogPayload | null {
  if (!description.startsWith('{')) return null;
  try {
    const parsed: unknown = JSON.parse(description);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as LogPayload : null;
  } catch { return null; }
}

// Builds a sentence from the structured (JSON) descriptions some events store.
function describePayload(action: string, data: LogPayload) {
  switch (action) {
    case 'historical_import_created': {
      const title = text(data.title), authors = authorNames(data.authors), year = data.researchYear ? String(data.researchYear) : '';
      if (!title) return 'Historical research record created.';
      return [`“${title}”`, authors && `by ${authors}`, year && `(${year})`].filter(Boolean).join(' ') + ' was added to the historical archive.';
    }
    case 'historical_metadata_corrected': return text(data.reason) ? `Research details corrected. Reason: ${text(data.reason)}` : 'Research details corrected.';
    case 'historical_document_uploaded':
    case 'historical_evidence_uploaded': {
      const kind = action === 'historical_document_uploaded' ? 'Research PDF' : 'Supporting evidence';
      return text(data.fileName) ? `${kind} “${text(data.fileName)}” uploaded.` : `${kind} uploaded.`;
    }
    case 'historical_import_archived': {
      const access = accessLabels[text(data.accessLevel)] ?? 'public metadata';
      return `Archived with ${access} access; full-text publication ${data.publicationAuthorized ? 'authorized' : 'not authorized'}.`;
    }
    case 'preservation_integrity_checked': {
      const version = data.version ? `Version ${String(data.version)}` : 'Document';
      return `${version} integrity check result: ${text(data.status) || 'not recorded'}.`;
    }
    case 'manuscript_archived': return data.version ? `Version ${String(data.version)} moved to long-term preservation.` : 'Manuscript moved to long-term preservation.';
    case 'preservation_backup_completed': {
      const count = Number(data.fileCount), size = fileSize(data.sizeBytes);
      return `Backup completed${Number.isFinite(count) ? ` with ${count} file${count === 1 ? '' : 's'}` : ''}${size ? ` (${size})` : ''}.`;
    }
    case 'adviser_assignment_changed': return text(data.reason) ? `Adviser assignment updated. Reason: ${text(data.reason)}` : 'Adviser assignment updated.';
    default: return text(data.reason) || text(data.message) || 'Additional details were recorded.';
  }
}

// Rewrites plain-text descriptions that expose internal record numbers.
function describeText(action: string, description: string) {
  if (action === 'user_created' || action === 'user_updated') {
    const role = description.match(/role ([\w-]+)/i)?.[1], status = description.match(/status ([\w-]+)/i)?.[1];
    const parts = [role && `Role: ${titleCase(role)}`, status && `Status: ${titleCase(status)}`].filter(Boolean);
    if (parts.length) return parts.join(' · ');
  }
  if (action === 'adviser_join_requested') return 'A student requested to join an adviser.';
  if (action === 'adviser_join_approved') return 'The adviser accepted a student join request.';
  if (action === 'adviser_join_rejected') return 'The adviser declined a student join request.';
  if (action === 'revision_deadline_extended') {
    const dates = description.match(/from (\S+) to (\S+)/);
    if (dates) return `Revision deadline moved from ${dates[1] === 'unassigned' ? 'no deadline' : dates[1]} to ${dates[2]} (Philippine time).`;
  }
  if (action === 'revision_requested') {
    const due = description.match(/^Due (\S+?)\.\s*([\s\S]*)$/);
    if (due) return due[2] ? `Due ${due[1]}. Remarks: ${due[2]}` : `Due ${due[1]}.`;
  }
  return description;
}

/** Turns a stored activity description (plain text or JSON) into a readable sentence without internal IDs. */
export function formatActivityDetails(action: string, description: string | null | undefined) {
  const value = (description ?? '').trim();
  if (!value) return '';
  const payload = parsePayload(value);
  return payload ? describePayload(action, payload) : describeText(action, value);
}

/** Hides fallback labels such as "Manuscript 12" that only show a database ID. */
export function formatActivityTarget(label: string) {
  return /^Manuscript \d+$/.test(label) ? 'Manuscript (title unavailable)' : label;
}

const calendar =new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'});
export function activityLogDate(value:string|null) {
  if(!value) return '';
  const date=new Date(value);
  if(Number.isNaN(date.getTime())) return '';
  const parts=calendar.formatToParts(date);
  return ['year','month','day'].map(type=>parts.find(part=>part.type===type)?.value).join('-');
}
