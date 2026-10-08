import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
const records = [
  { name: "Manuscript records", value: "1,284" },
  { name: "Metadata records", value: "3,160" },
  { name: "Archive overview", value: "92% complete" },
];

export default function Repository_Management() {
  return (
    <WorkspacePage title="Repository oversight" description="Review manuscript records, metadata coverage, and archive completeness.">

      <div className="grid gap-3.5 md:grid-cols-3">
        {records.map((record) => (
          <div key={record.name} className="surface-card role-card">
            <p className="text-sm text-slate-500">{record.name}</p>
            <p className="mt-3 text-2xl font-bold text-slate-900">{record.value}</p>
          </div>
        ))}
      </div>
    </WorkspacePage>
  );
}
