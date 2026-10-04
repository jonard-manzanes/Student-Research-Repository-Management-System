import { NavLink } from "react-router";
import SidebarShell from "./SidebarShell";

export default function HeadSidebar() {
  return (
    <SidebarShell title="Department Head">
      <NavLink end to="/head" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        Dashboard
      </NavLink>
      <NavLink to="/head/approvals" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        Final approvals
      </NavLink>
      <NavLink to="/head/manuscripts" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        Manuscripts
      </NavLink>
      <NavLink to="/head/reports" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        Reports
      </NavLink>
      <NavLink to="/head/analytics" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        Analytics
      </NavLink>
    </SidebarShell>
  );
}
