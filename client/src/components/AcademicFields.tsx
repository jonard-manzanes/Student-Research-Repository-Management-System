import type { SubmissionOptions } from "../types/manuscript";
export function AcademicFields({ options, departmentId, programId, onDepartmentChange, onProgramChange, disabled = false, idPrefix }: {
  options: Pick<SubmissionOptions, "departments" | "programs">; departmentId: string; programId: string;
  onDepartmentChange: (value: string) => void; onProgramChange: (value: string) => void;
  disabled?: boolean; idPrefix: string;
}) {
  return <div className="academic-fields">
    <div className="auth-field"><label htmlFor={`${idPrefix}-department`}>Department</label>
      <select id={`${idPrefix}-department`} value={departmentId} onChange={event => { onDepartmentChange(event.target.value); onProgramChange(""); }} disabled={disabled} required>
        <option value="">Select department</option>
        {options.departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></div>
    <div className="auth-field"><label htmlFor={`${idPrefix}-program`}>Program</label>
      <select id={`${idPrefix}-program`} value={programId} onChange={event => onProgramChange(event.target.value)} disabled={disabled || !departmentId} required>
        <option value="">Select program</option>
        {options.programs.filter(item => item.department_id === Number(departmentId)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></div>
  </div>;
}
