import { useState, type FormEvent } from "react";
import { Button, Modal } from "../ui";
import type { AdminProgram } from "../../types/admin";
import type { AdminImportInput } from "../../data/mock/admin/store";

const academicYears = ["2025-2026", "2024-2025", "2023-2024", "2022-2023", "2021-2022"];
const empty = { title: "", authors: "", adviserName: "", programId: "", academicYear: academicYears[1], abstract: "", keywords: "", fileName: "" };
const splitList = (value: string) => value.split(/[,;\n]/).map(item => item.trim()).filter(Boolean);

/** Demo-only import: records metadata in session state; the chosen PDF is never uploaded. */
export function ImportManuscriptModal({ programs, onImport, onClose }: {
  programs: AdminProgram[]; onImport: (input: AdminImportInput) => void; onClose: () => void;
}) {
  const [form, setForm] = useState(empty);
  const [fileSizeMb, setFileSizeMb] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof empty, value: string) => setForm(current => ({ ...current, [key]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const authors = splitList(form.authors), keywords = splitList(form.keywords);
    if (form.title.trim().length < 10) return setError("Enter the full research title.");
    if (!authors.length) return setError("Enter at least one author.");
    if (!form.programId) return setError("Select the program.");
    if (!form.abstract.trim()) return setError("Enter the abstract.");
    if (!keywords.length) return setError("Enter at least one keyword.");
    if (!form.fileName) return setError("Choose the final PDF to reference.");
    onImport({ title: form.title.trim(), authors, keywords, adviserName: form.adviserName.trim() || "Not recorded", programId: form.programId,
      academicYear: form.academicYear, abstract: form.abstract.trim(), fileName: form.fileName, fileSizeMb });
  };

  return <Modal open title="Import existing manuscript" onClose={onClose} className="admin-modal admin-modal-wide"
    footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="admin-import-form">Add to session</Button></>}>
    <p className="admin-modal-text">Demo form: the record is added to this browser session only. The selected file is not uploaded.</p>
    <form id="admin-import-form" className="admin-form-grid admin-detail-section" onSubmit={submit} noValidate>
      <div className="submit-field submit-field-full"><label htmlFor="import-title">Research title</label>
        <input id="import-title" value={form.title} onChange={event => set("title", event.target.value)} /></div>
      <div className="submit-field submit-field-full"><label htmlFor="import-authors">Authors</label>
        <input id="import-authors" placeholder="Separate names with commas" value={form.authors} onChange={event => set("authors", event.target.value)} /></div>
      <div className="submit-field"><label htmlFor="import-program">Program</label>
        <select id="import-program" value={form.programId} onChange={event => set("programId", event.target.value)}>
          <option value="">Select program</option>
          {programs.map(program => <option key={program.id} value={program.id}>{program.name}</option>)}
        </select></div>
      <div className="submit-field"><label htmlFor="import-year">Academic year</label>
        <select id="import-year" value={form.academicYear} onChange={event => set("academicYear", event.target.value)}>
          {academicYears.map(year => <option key={year}>{year}</option>)}
        </select></div>
      <div className="submit-field submit-field-full"><label htmlFor="import-adviser">Adviser</label>
        <input id="import-adviser" placeholder="Optional" value={form.adviserName} onChange={event => set("adviserName", event.target.value)} /></div>
      <div className="submit-field submit-field-full"><label htmlFor="import-abstract">Abstract</label>
        <textarea id="import-abstract" rows={4} value={form.abstract} onChange={event => set("abstract", event.target.value)} /></div>
      <div className="submit-field"><label htmlFor="import-keywords">Keywords</label>
        <input id="import-keywords" placeholder="Separate with commas" value={form.keywords} onChange={event => set("keywords", event.target.value)} /></div>
      <div className="submit-field"><label htmlFor="import-file">Final PDF</label>
        <input id="import-file" type="file" accept="application/pdf" onChange={event => {
          const file = event.target.files?.[0];
          set("fileName", file?.name ?? "");
          setFileSizeMb(file ? Math.round(file.size / 104857.6) / 10 : 0);
        }} /></div>
      {error && <p className="admin-form-error submit-field-full" role="alert">{error}</p>}
    </form>
  </Modal>;
}
