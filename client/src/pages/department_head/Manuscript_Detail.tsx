import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
import { Link } from "react-router";

export default function HeadManuscriptDetail() {
  return (
    <WorkspacePage title="Institutional impact and community health systems" description="Review researcher information, research insights, and final decision options.">
      <Link className="text-sm font-medium text-primary hover:text-primary-hover" to="/head/manuscripts">← Back to manuscripts</Link>

      <div className="grid gap-3.5 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="space-y-3.5">
          <div className="surface-card role-card">
            <h2 className="text-lg font-semibold text-slate-900">Student and adviser information</h2>
            <dl className="mt-4 grid gap-3 text-sm text-slate-600 sm:grid-cols-2">
              <div><dt className="font-medium text-slate-800">Student</dt><dd>Jane Student</dd></div>
              <div><dt className="font-medium text-slate-800">Adviser</dt><dd>Prof. Lina Santos</dd></div>
              <div><dt className="font-medium text-slate-800">Program</dt><dd>BS Computer Science</dd></div>
              <div><dt className="font-medium text-slate-800">Department</dt><dd>College of Computing</dd></div>
            </dl>
          </div>

          <div className="surface-card role-card">
            <h2 className="text-lg font-semibold text-slate-900">AI research insights</h2>
            <p className="mt-3 text-sm text-slate-600">
              The manuscript demonstrates strong alignment with institutional digital transformation priorities and clear research impact on community programs.
            </p>
          </div>
        </section>

        <aside className="space-y-3.5">
          <div className="surface-card role-card">
            <h2 className="text-lg font-semibold text-slate-900">Decision actions</h2>
            <div className="mt-4 space-y-3">
              <button className="button button-primary button-md w-full" type="button">Final approve</button>
              <button className="button button-secondary button-md w-full" type="button">Return for revision</button>
            </div>
          </div>

          <div className="surface-card role-card">
            <h2 className="text-lg font-semibold text-slate-900">Similarity report</h2>
            <p className="mt-3 text-sm text-slate-600">Overall similarity: 8.4% · acceptable threshold</p>
          </div>
        </aside>
      </div>
    </WorkspacePage>
  );
}
