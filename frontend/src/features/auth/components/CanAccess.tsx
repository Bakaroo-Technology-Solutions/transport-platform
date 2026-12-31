import type { PropsWithChildren, ReactNode } from "react";
import { hasAllPermissions, hasAnyPermission } from "../access";
import { useAuth } from "../context/AuthContext";

interface CanAccessProps extends PropsWithChildren {
  permissions: readonly string[];
  match?: "all" | "any";
  fallback?: ReactNode;
}

export function CanAccess({
  permissions,
  match = "all",
  fallback = null,
  children,
}: CanAccessProps) {
  const { session } = useAuth();
  const allowed =
    match === "all"
      ? hasAllPermissions(session, permissions)
      : hasAnyPermission(session, permissions);

  return allowed ? <>{children}</> : <>{fallback}</>;
}
