import { useState } from "react";
import { AdminPage, ConfirmDialog } from "../../components/admin/AdminUI";
import { StudentSection } from "../../components/student/StudentUI";
import { Button } from "../../components/ui";
import { adminActions, useAdminData } from "../../hooks/useAdminData";
import { showNotification } from "../../services/notificationService";
import type { AdminSettings } from "../../types/admin";
import { adminRoleLabels } from "../../utils/adminStats";
import { isValidEmail } from "../../utils/adminForms";

type Section = keyof AdminSettings;
type NumberField<S extends Section> = { section: S; key: keyof AdminSettings[S]; label: string; min: number; max: number; unit?: string };

const sectionLabels: Record<Section, string> = { general: "General", manuscript: "Manuscript", security: "Security", preservation: "Preservation" };
const manuscriptFields: NumberField<"manuscript">[] = [
  { section: "manuscript", key: "maxUploadMb", label: "Maximum upload size", min: 1, max: 100, unit: "MB" },
  { section: "manuscript", key: "maxAuthors", label: "Maximum authors per manuscript", min: 1, max: 10 },
  { section: "manuscript", key: "maxKeywords", label: "Maximum keywords", min: 3, max: 15 },
  { section: "manuscript", key: "abstractWordLimit", label: "Abstract word limit", min: 100, max: 1000, unit: "words" },
  { section: "manuscript", key: "similarityThreshold", label: "Similarity warning threshold", min: 5, max: 100, unit: "%" },
  { section: "manuscript", key: "revisionWindowDays", label: "Default revision window", min: 1, max: 60, unit: "days" },
];
const securityFields: NumberField<"security">[] = [
  { section: "security", key: "sessionTimeoutMinutes", label: "Session timeout", min: 5, max: 240, unit: "minutes" },
  { section: "security", key: "maxLoginAttempts", label: "Failed login attempts before lockout", min: 3, max: 10 },
  { section: "security", key: "passwordMinLength", label: "Minimum password length", min: 8, max: 32, unit: "characters" },
];
const preservationFields: NumberField<"preservation">[] = [
  { section: "preservation", key: "integrityIntervalDays", label: "File integrity verification interval", min: 1, max: 90, unit: "days" },
  { section: "preservation", key: "retentionYears", label: "Archival retention period", min: 5, max: 50, unit: "years" },
  { section: "preservation", key: "backupRetentionDays", label: "Backup retention", min: 7, max: 365, unit: "days" },
];
const numberFields = [...manuscriptFields, ...securityFields, ...preservationFields] as NumberField<Section>[];

function validate(settings: AdminSettings) {
  const { general } = settings;
  if (!general.repositoryName.trim() || !general.institution.trim() || !general.campus.trim()) return "General settings cannot be empty.";
  if (!isValidEmail(general.contactEmail)) return "Enter a valid repository contact email.";
  const invalid = numberFields.find(field => {
    const value = settings[field.section][field.key] as number;
    return !Number.isInteger(value) || value < field.min || value > field.max;
  });
  return invalid ? `${invalid.label} must be a whole number from ${invalid.min} to ${invalid.max}.` : null;
}

export default function System_Settings() {
  const data = useAdminData();
  const [draft, setDraft] = useState(data.settings);
  const [confirm, setConfirm] = useState<"save" | "cancel" | null>(null);
  const changed = (Object.keys(sectionLabels) as Section[]).filter(section => JSON.stringify(draft[section]) !== JSON.stringify(data.settings[section]));
  const set = <S extends Section>(section: S, key: keyof AdminSettings[S], value: AdminSettings[S][keyof AdminSettings[S]]) =>
    setDraft(current => ({ ...current, [section]: { ...current[section], [key]: value } }));

  const numberInput = <S extends Section>(field: NumberField<S>) => {
    const id = `setting-${String(field.key)}`;
    return <div key={id} className="submit-field">
      <label htmlFor={id}>{field.label}{field.unit && ` (${field.unit})`}</label>
      <input id={id} type="number" inputMode="numeric" min={field.min} max={field.max} value={Number.isNaN(draft[field.section][field.key]) ? "" : String(draft[field.section][field.key])}
        onChange={event => set(field.section, field.key, (event.target.value === "" ? NaN : Number(event.target.value)) as AdminSettings[S][keyof AdminSettings[S]])} />
    </div>;
  };
  const textInput = (key: keyof AdminSettings["general"], label: string, type = "text") => <div className="submit-field">
    <label htmlFor={"setting-" + key}>{label}</label>
    <input id={"setting-" + key} type={type} value={draft.general[key]} onChange={event => set("general", key, event.target.value)} />
  </div>;

  const save = () => {
    setConfirm(null);
    const problem = validate(draft);
    if (problem) { showNotification("error", problem); return; }
    const settings = { ...draft, general: { ...draft.general, repositoryName: draft.general.repositoryName.trim() } };
    adminActions.saveSettings(settings, changed.map(section => sectionLabels[section] + " settings"));
    setDraft(settings);
    showNotification("success", "Settings saved for this demo session. No server configuration was changed.");
  };

  return <AdminPage title="System settings" description="Repository configuration, academic structure, security, and preservation policies.">
    <div className="admin-grid-2">
      <StudentSection title="General settings">
        <div className="admin-form-grid">
          <div className="submit-field-full">{textInput("repositoryName", "Repository name")}</div>
          {textInput("institution", "Institution")}
          {textInput("campus", "Campus")}
          <div className="submit-field-full">{textInput("contactEmail", "Repository contact email", "email")}</div>
        </div>
      </StudentSection>

      <StudentSection title="Academic structure" description="Departments and programs used for filtering and reports.">
        <ul className="admin-list">
          {data.departments.map(department => <li key={department.id}>
            <strong>{department.name}</strong>
            <span>{data.programs.filter(program => program.departmentId === department.id).map(program => program.code).join(" · ")}</span>
          </li>)}
        </ul>
      </StudentSection>

      <StudentSection title="Manuscript settings">
        <div className="admin-form-grid">
          <div className="submit-field"><label htmlFor="setting-fileType">Allowed file type</label>
            <select id="setting-fileType" value={draft.manuscript.allowedFileType} disabled><option>PDF</option></select></div>
          {manuscriptFields.map(numberInput)}
        </div>
      </StudentSection>

      <StudentSection title="Security settings">
        <div className="admin-form-grid">
          {securityFields.map(numberInput)}
          <label className="admin-checkbox submit-field-full">
            <input type="checkbox" checked={draft.security.requireAdminActivation} onChange={event => set("security", "requireAdminActivation", event.target.checked)} />
            Require administrator activation for adviser and department head accounts
          </label>
        </div>
        <h3 className="admin-detail-section admin-subheading">Role-based permissions</h3>
        <ul className="admin-list">
          {data.rolePermissions.map(permission => <li key={permission.role}><strong>{adminRoleLabels[permission.role]}</strong><span>{permission.summary}</span></li>)}
        </ul>
      </StudentSection>

      <StudentSection title="Preservation settings">
        <div className="admin-form-grid">
          <div className="submit-field"><label htmlFor="setting-frequency">Backup frequency</label>
            <select id="setting-frequency" value={draft.preservation.backupFrequency} onChange={event => set("preservation", "backupFrequency", event.target.value as AdminSettings["preservation"]["backupFrequency"])}>
              {["Daily", "Weekly", "Monthly"].map(value => <option key={value}>{value}</option>)}
            </select></div>
          <div className="submit-field"><label htmlFor="setting-fullDay">Full backup day</label>
            <select id="setting-fullDay" value={draft.preservation.fullBackupDay} onChange={event => set("preservation", "fullBackupDay", event.target.value)}>
              {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map(value => <option key={value}>{value}</option>)}
            </select></div>
          {preservationFields.map(numberInput)}
        </div>
      </StudentSection>
    </div>

    <div className="admin-settings-actions">
      <p role="status">{changed.length ? `Unsaved changes: ${changed.map(section => sectionLabels[section]).join(", ")}` : "All changes saved. Settings are demo values stored for this session only."}</p>
      <Button disabled={!changed.length} onClick={() => setConfirm("cancel")}>Cancel</Button>
      <Button variant="primary" disabled={!changed.length} onClick={() => setConfirm("save")}>Save settings</Button>
    </div>

    <ConfirmDialog open={confirm === "save"} title="Save settings" confirmLabel="Save" onClose={() => setConfirm(null)} onConfirm={save}
      message={`Save changes to ${changed.map(section => sectionLabels[section].toLowerCase()).join(", ")} settings? This updates the demo session only and does not change the live system configuration.`} />
    <ConfirmDialog open={confirm === "cancel"} title="Discard changes" confirmLabel="Discard" danger onClose={() => setConfirm(null)}
      onConfirm={() => { setDraft(data.settings); setConfirm(null); showNotification("info", "Unsaved settings changes were discarded."); }}
      message="Discard all unsaved settings changes?" />
  </AdminPage>;
}
