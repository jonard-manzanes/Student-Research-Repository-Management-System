import { NavLink } from "react-router";
import SidebarShell from "./SidebarShell";

export default function AdviserSidebar() {
  return (
    <SidebarShell title="Adviser">
      <NavLink end to="/adviser" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        Dashboard
      </NavLink>
      <NavLink to="/adviser/reviews" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        Manuscript reviews
      </NavLink>
      <NavLink to="/adviser/advisees" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        My advisees
      </NavLink>
      <NavLink to="/adviser/history" className={({ isActive }) => isActive ? "sidebar-link active" : "sidebar-link"}>
        Review history
      </NavLink>
    </SidebarShell>
  );
}
