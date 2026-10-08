import { Navigate, Outlet } from "react-router";
import { useAuth } from "../hooks/useAuth";
import { getRoleHomePath, type UserRole } from "./roles";

export default function ProtectedRoute({ allowedRoles }: { allowedRoles: UserRole[] }) {
  const { isAuthenticated, role } = useAuth();

  if (!isAuthenticated || !role) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(role)) {
    return <Navigate to={getRoleHomePath(role)} replace />;
  }

  return <Outlet />;
}
