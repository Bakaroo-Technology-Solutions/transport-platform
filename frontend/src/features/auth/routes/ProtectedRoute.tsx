import type { PropsWithChildren } from "react";
import { Alert, Box, Button, CircularProgress, Stack } from "@mui/material";
import { Navigate, useLocation } from "react-router-dom";
import { canAccessShellPath } from "../../../app/layouts/appShellNavigation";
import {
  getDefaultRoute,
  isPrivateAppPath,
  isMobileOnlyAccount,
  isPlatformAdmin,
  resolveAccessFailureRedirect,
} from "../access";
import { useAuth } from "../context/AuthContext";
import type { AuthSession } from "../types";
import { useRuntimeCapabilities } from "../../runtime/context/RuntimeCapabilitiesContext";
import { PermissionGuard } from "./PermissionGuard";

interface ProtectedRouteProps extends PropsWithChildren {
  allowedRoles?: string[];
  authorize?: (session: AuthSession | null) => boolean;
  requiredPermissions?: readonly string[];
  permissionMatch?: "all" | "any";
}

export function ProtectedRoute({
  children,
  allowedRoles,
  authorize,
  requiredPermissions,
  permissionMatch = "all",
}: ProtectedRouteProps) {
  const {
    isAuthenticated,
    isLoading,
    hasRole,
    session,
    legalConsentError,
    legalConsentStatus,
    refreshLegalConsent,
    signOut,
  } = useAuth();
  const { isLoading: isRuntimeLoading, moduleAccess } =
    useRuntimeCapabilities();
  const location = useLocation();

  function renderUnauthorizedRedirect() {
    const fallbackRoute = resolveAccessFailureRedirect(
      session,
      location.pathname,
    );

    if (fallbackRoute && fallbackRoute !== location.pathname) {
      return <Navigate to={fallbackRoute} replace />;
    }

    return (
      <Navigate
        to="/unauthorized"
        replace
        state={{
          from: location,
          fallbackTo: getDefaultRoute(session),
        }}
      />
    );
  }

  if (!isLoading && isAuthenticated && isMobileOnlyAccount(session)) {
    return <Navigate to="/unauthorized" replace />;
  }

  if (
    isLoading ||
    (isAuthenticated && isPrivateAppPath(location.pathname) && isRuntimeLoading)
  ) {
    return (
      <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <CircularProgress color="secondary" />
      </Box>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (session?.identity.mustChangePassword && location.pathname !== "/account/password") {
    return <Navigate to="/account/password" replace />;
  }

  if (session?.identity.mfaEnrollmentRequired && !["/account/password", "/account/authenticator"].includes(location.pathname)) {
    return <Navigate to="/account/authenticator" replace />;
  }

  const isLegalConsentPage = location.pathname === "/account/legal-consent";
  const isRequiredAccountAction = ["/account/password", "/account/authenticator"].includes(location.pathname);
  const consentApplies = !isPlatformAdmin(session);
  if (!consentApplies && isLegalConsentPage) {
    return <Navigate to={getDefaultRoute(session)} replace />;
  }
  if (consentApplies && !isLegalConsentPage && !isRequiredAccountAction && !legalConsentStatus && !legalConsentError) {
    return (
      <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <CircularProgress color="secondary" />
      </Box>
    );
  }
  if (consentApplies && !isLegalConsentPage && !isRequiredAccountAction && (legalConsentError || legalConsentStatus?.required)) {
    return <Navigate to="/account/legal-consent" replace />;
  }
  if (consentApplies && isLegalConsentPage && legalConsentStatus && !legalConsentStatus.required && !legalConsentError) {
    return <Navigate to={getDefaultRoute(session)} replace />;
  }
  if (consentApplies && isLegalConsentPage && legalConsentError && !legalConsentStatus) {
    return (
      <Stack spacing={2} sx={{ minHeight: "100vh", justifyContent: "center", p: 3 }}>
        <Alert severity="error" action={<Button onClick={() => void refreshLegalConsent()}>Retry</Button>}>
          Your current legal acceptance status could not be checked. Retry before continuing.
        </Alert>
        <Button onClick={signOut} sx={{ alignSelf: "center" }}>Sign out</Button>
      </Stack>
    );
  }

  if (session?.identity.subscriptionRecovery && !["/company/subscription-billing", "/account/password", "/account/authenticator", "/account/legal-consent"].includes(location.pathname)) {
    return <Navigate to="/company/subscription-billing" replace />;
  }

  if (allowedRoles && !allowedRoles.some((role) => hasRole(role))) {
    return renderUnauthorizedRedirect();
  }

  if (authorize && !authorize(session)) {
    return renderUnauthorizedRedirect();
  }

  if (
    isPrivateAppPath(location.pathname) &&
    !canAccessShellPath(session, moduleAccess, location.pathname)
  ) {
    return renderUnauthorizedRedirect();
  }

  if (requiredPermissions) {
    return (
      <PermissionGuard
        requiredPermissions={requiredPermissions}
        match={permissionMatch}
        fallback={renderUnauthorizedRedirect()}
      >
        {children}
      </PermissionGuard>
    );
  }

  return <>{children}</>;
}
