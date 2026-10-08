import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
const records = [
  { name: "QR records", count: "1,640" },
  { name: "Verification status", count: "94% valid" },
  { name: "Superseded versions", count: "212" },
];

export default function QR_Verification() {
  return (
    <WorkspacePage title="QR validation management" description="Monitor QR verification records and manuscript version validity.">

      <div className="grid gap-3.5 md:grid-cols-3">
        {records.map((record) => (
          <div key={record.name} className="surface-card role-card">
            <p className="text-sm text-slate-500">{record.name}</p>
            <p className="mt-3 text-2xl font-bold text-slate-900">{record.count}</p>
          </div>
        ))}
      </div>
    </WorkspacePage>
  );
}
