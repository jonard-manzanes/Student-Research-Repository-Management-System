import { NavLink } from "react-router";
import { navigationConfig } from "../../config/navigation";
import SidebarShell from "../Sidebar/SidebarShell";

type RoleKey = keyof typeof navigationConfig;

export default function RoleSidebar({ role }: { role: Exclude<RoleKey, "public"> }) {
  const config = navigationConfig[role];

  return (
    <SidebarShell title={config.title}>
      {config.items.map((item) => (
        <NavLink
          key={item.to}
          end={item.end}
          to={item.to}
          className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`.trim()}
        >
          {item.label}
        </NavLink>
      ))}
    </SidebarShell>
  );
}
