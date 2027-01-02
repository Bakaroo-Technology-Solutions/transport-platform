import type { PropsWithChildren, ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { hasAllPermissions, hasAnyPermission } from "../access";
import { useAuth } from "../context/AuthContext";

interface PermissionGuardProps extends PropsWithChildren {
  requiredPermissions: readonly string[];
  match?: "all" | "any";
  fallback?: ReactNode;
}

export function PermissionGuard({
  requiredPermissions,
  match = "all",
  fallback = <Navigate to="/unauthorized" replace />,
  children,
}: PermissionGuardProps) {
  const { session } = useAuth();
  const allowed =
    match === "all"
      ? hasAllPermissions(session, requiredPermissions)
      : hasAnyPermission(session, requiredPermissions);

  return allowed ? <>{children}</> : <>{fallback}</>;
}
