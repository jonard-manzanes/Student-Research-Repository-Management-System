import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
export default function HeadProfile() {
  return (
    <WorkspacePage title="Department head profile" description="View your department oversight and research review responsibilities.">

      <div className="grid gap-3.5 lg:grid-cols-[0.8fr_1.2fr]">
        <section className="surface-card role-card">
          <div className="flex items-center gap-4">
            <div className="role-profile-initials">AA</div>
            <div>
              <h2 className="text-xl font-semibold text-slate-900">Asst. Dean Aria Alvarez</h2>
              <p className="text-sm text-slate-600">Department head · Research and academic programs</p>
            </div>
          </div>
        </section>

        <section className="surface-card role-card">
          <h2 className="text-lg font-semibold text-slate-900">Review oversight</h2>
          <dl className="mt-4 grid gap-3.5 text-sm text-slate-600 sm:grid-cols-2">
            <div><dt className="font-medium text-slate-800">Programs</dt><dd>7 departments</dd></div>
            <div><dt className="font-medium text-slate-800">Final reviews</dt><dd>12 active</dd></div>
            <div><dt className="font-medium text-slate-800">Approved</dt><dd>94 manuscripts</dd></div>
            <div><dt className="font-medium text-slate-800">Adviser workload</dt><dd>Moderate</dd></div>
          </dl>
        </section>
      </div>
    </WorkspacePage>
  );
}
