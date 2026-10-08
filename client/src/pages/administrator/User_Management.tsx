import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
const users = [
  { role: "Students", count: "852" },
  { role: "Advisers", count: "64" },
  { role: "Department heads", count: "12" },
  { role: "Administrators", count: "8" },
];

export default function User_Management() {
  return (
    <WorkspacePage title="Account roles and permissions" description="Review account totals across the existing system roles.">

      <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-4">
        {users.map((user) => (
          <div key={user.role} className="surface-card role-card">
            <p className="text-sm text-slate-500">{user.role}</p>
            <p className="mt-3 text-2xl font-bold text-slate-900">{user.count}</p>
          </div>
        ))}
      </div>
    </WorkspacePage>
  );
}
