import { NavLink } from "react-router";
import SidebarShell from "./SidebarShell";

export default function StudentSidebar() {
  return (
    <SidebarShell title="Student">
      <NavLink end to="/student" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        Dashboard
      </NavLink>
      <NavLink to="/student/manuscripts" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        My manuscripts
      </NavLink>
      <NavLink to="/student/submit" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        Submit manuscript
      </NavLink>
      <NavLink to="/student/notifications" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        Notifications
      </NavLink>
      <NavLink to="/student/revisions" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        Revision requests
      </NavLink>
      <NavLink to="/student/versions" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        Versions
      </NavLink>
    </SidebarShell>
  );
}
