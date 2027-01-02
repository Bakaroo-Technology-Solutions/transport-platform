import { WorkspaceSearch } from "./WorkspaceSearch";
import { env } from "../../shared/config/env";
import { Suspense, useEffect, useState } from "react";
import MoreHorizRoundedIcon from "@mui/icons-material/MoreHorizRounded";
import {
  AppBar,
  Avatar,
  Badge,
  Box,
  Button,
  Chip,
  Container,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Toolbar,
  Typography,
} from "@mui/material";
import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import LaunchRoundedIcon from "@mui/icons-material/LaunchRounded";
import NotificationsRoundedIcon from "@mui/icons-material/NotificationsRounded";
import CircleIcon from "@mui/icons-material/Circle";
import {
  Link as RouterLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  buildAppShellView,
  findAppShellNavItemForPath,
  getAppShellHomePath,
  getAppShellProfilePath,
} from "./appShellNavigation";
import { getRoleLabel } from "../../features/auth/access";
import { useAuth } from "../../features/auth/context/AuthContext";
import {
  notificationApi,
  type NotificationSummaryRecord,
} from "../../features/notifications/api/notificationApi";
import { useRuntimeCapabilities } from "../../features/runtime/context/RuntimeCapabilitiesContext";
import { BrandMark } from "../../shared/components/BrandMark";
import { AppErrorBoundary } from "../../shared/components/AppErrorBoundary";
import { LoadingState } from "../../shared/components/LoadingState";
import { layoutTokens, shadowTokens, spacingTokens, surfaceTokens } from "../../shared/theme/tokens";

const drawerWidth = layoutTokens.drawerWidth;

function getDisplayName(firstName?: string | null, lastName?: string | null) {
  return [firstName, lastName].filter(Boolean).join(" ");
}

function getInitials(label: string) {
  return label
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function AppShell() {
  const sidebar = {
    background: surfaceTokens.shellSidebarBase,
    text: "#ffffff",
    muted: "rgba(255,255,255,.78)",
    border: surfaceTokens.shellCardBorder,
    card: surfaceTokens.shellCardBg,
    selected: surfaceTokens.shellSelectedBg,
    selectedHover: surfaceTokens.shellSelectedBgHover,
    hover: surfaceTokens.shellHoverBg,
  };
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationAnchorEl, setNotificationAnchorEl] =
    useState<HTMLElement | null>(null);
  const [userMenuAnchorEl, setUserMenuAnchorEl] = useState<HTMLElement | null>(
    null,
  );
  const [unreadCount, setUnreadCount] = useState(0);
  const [latestNotifications, setLatestNotifications] = useState<
    NotificationSummaryRecord[]
  >([]);
  const { session, signOut } = useAuth();
  const { branding, capabilities, moduleAccess } = useRuntimeCapabilities();
  const location = useLocation();
  const navigate = useNavigate();
  const shellView = buildAppShellView(session, moduleAccess);
  const visibleSections = shellView.sections;
  const currentItem = findAppShellNavItemForPath(
    location.pathname,
    visibleSections,
  );
  const displayName =
    getDisplayName(session?.identity.firstName, session?.identity.lastName) ||
    session?.identity.email ||
    "Unknown user";
  const workspaceLabel =
    shellView.scope === "platform"
      ? "Platform administration"
      : capabilities?.tenantProfile.companyName ||
        capabilities?.tenantProfile.legalName ||
        branding?.displayName ||
        session?.identity.tenantId ||
        "Workspace";
  const driverPortal = shellView.scope === "driver";
  const riderPortal = shellView.scope === "rider";
  const organizationPortal = shellView.scope === "organization";
  const platformAdmin = shellView.scope === "platform";
  const workspaceHomePath = getAppShellHomePath(session, moduleAccess);
  const profilePath = getAppShellProfilePath(session, moduleAccess);
  const notificationTarget = driverPortal
    ? "/portal/driver/notifications"
    : riderPortal
      ? "/portal/rider/notifications"
      : organizationPortal
        ? "/portal/organization/notifications"
        : "/company/notifications";
  const notificationUserId = session?.identity.id ?? null;
  const notificationTenantId = session?.identity.tenantId ?? null;

  useEffect(() => {
    if (platformAdmin) {
      setUnreadCount(0);
      setLatestNotifications([]);
      return;
    }

    let cancelled = false;

    async function loadNotifications() {
      try {
        const [unread, latest] = await Promise.all([
          notificationApi.getUnreadCount(),
          notificationApi.getLatestNotifications(5),
        ]);
        if (cancelled) {
          return;
        }
        setUnreadCount(unread.unreadCount);
        setLatestNotifications(latest);
      } catch {
        // Keep the last known values; a failed refresh must not look like an
        // empty inbox or silently clear the unread badge.
      }
    }

    void loadNotifications();
    const refreshTimer = window.setInterval(() => {
      void loadNotifications();
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(refreshTimer);
    };
  }, [notificationTenantId, notificationUserId, platformAdmin]);

  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  const drawer = (
    <Stack sx={{ height: "100%", bgcolor: sidebar.background, color: sidebar.text, backgroundImage: "none" }}>
      <Box sx={{ height: 72, flexShrink: 0, display: "flex", alignItems: "center", bgcolor: "#fff", borderBottom: "1px solid", borderColor: "divider" }}>
        <Box component={RouterLink} to={workspaceHomePath} aria-label="Bakaroo Transport dashboard" sx={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: "100%", textDecoration: "none" }}>
          <BrandMark compact inverse usePlatformLogo />
        </Box>
      </Box>
      <Box sx={{ mx: 1.5, my: 1.5, px: 1.75, py: 1.5, bgcolor: sidebar.card, border: `1px solid ${sidebar.border}`, borderRadius: 1.5, boxShadow: "inset 0 1px 0 rgba(255,255,255,.04)" }}>
        <Typography variant="caption" sx={{ color: sidebar.muted, display: "block", textTransform: "uppercase", letterSpacing: ".08em", fontWeight: 800 }}>
          {shellView.scopeLabel}
        </Typography>
        <Typography variant="subtitle2" sx={{ color: sidebar.text, fontWeight: 700, mt: .35 }} noWrap>
          {workspaceLabel}
        </Typography>
      </Box>
      <Box sx={{ flexGrow: 1, overflowY: "auto", px: 1.5, py: 1 }}>
        <Stack spacing={1.75}>
          {visibleSections.map((section) => (
            <Box key={section.title}>
              <Typography
                variant="overline"
                sx={{ px: 1.4, pb: 0.9, display: "block", color: sidebar.muted, fontSize: ".59rem", letterSpacing: ".12em", lineHeight: 1.4, fontWeight: 700 }}
              >
                {section.title}
              </Typography>
              <List disablePadding>
                {section.items.map((item) => {
                  const selected = currentItem?.to === item.to;
                  return (
                    <ListItemButton
                      key={item.to}
                      component={RouterLink}
                      to={item.to}
                      selected={selected}
                      aria-current={selected ? "page" : undefined}
                      sx={{
                        mb: 0.4,
                        minHeight: 46,
                        py: 0.75,
                        px: 1.4,
                        color: sidebar.text,
                        borderRadius: 1.5,
                        border: "1px solid transparent",
                        "&.Mui-selected": {
                          bgcolor: sidebar.selected,
                          color: sidebar.text,
                          borderColor: sidebar.border,
                          boxShadow: "inset 3px 0 0 #ffffff",
                        },
                        "&.Mui-selected:hover": { bgcolor: sidebar.selectedHover },
                        "&:hover": { bgcolor: sidebar.hover },
                      }}
                    >
                      <ListItemIcon
                        sx={{
                          minWidth: 30,
                          color: sidebar.text,
                        }}
                      >
                        {item.icon}
                      </ListItemIcon>
                      <ListItemText
                        primary={item.label}
                        primaryTypographyProps={{
                          fontWeight: 700,
                          fontSize: ".8rem",
                          color: "inherit",
                        }}
                      />
                    </ListItemButton>
                  );
                })}
              </List>
            </Box>
          ))}
        </Stack>
      </Box>

      <Divider sx={{ borderColor: sidebar.border }} />
      <Box sx={{ px: 1.6, py: 1.4 }}>
        <Stack spacing={1}>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 1 }}>
            <CircleIcon sx={{ fontSize: 8, color: "#80cbc4" }} />
            <Typography variant="caption" sx={{ color: sidebar.muted, fontWeight: 700 }}>Workspace access</Typography>
          </Stack>
          <Button
            component="a"
            href={env.publicSiteUrl}
            sx={{ color: sidebar.text, justifyContent: "flex-start", fontSize: ".75rem", fontWeight: 700 }}
            endIcon={<LaunchRoundedIcon />}
          >
            Open public site
          </Button>
        </Stack>
      </Box>
    </Stack>
  );

  const notificationMenuContent =
    platformAdmin || latestNotifications.length === 0 ? (
      <MenuItem disabled>
        <ListItemText
          primary={
            platformAdmin
              ? "No platform notifications"
              : "No recent notifications"
          }
          secondary={
            platformAdmin
              ? "Notification delivery is focused on tenant and portal users today."
              : "New operational alerts will appear here."
          }
        />
      </MenuItem>
    ) : (
      latestNotifications.map((notification) => (
        <MenuItem
          key={notification.id}
          onClick={() => {
            setNotificationAnchorEl(null);
            navigate(notificationTarget);
          }}
          sx={{ alignItems: "flex-start", whiteSpace: "normal" }}
        >
          <ListItemText
            primary={notification.title}
            secondary={notification.message}
            primaryTypographyProps={{
              fontWeight: notification.readStatus === "UNREAD" ? 700 : 500,
            }}
            secondaryTypographyProps={{
              sx: {
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              },
            }}
          />
        </MenuItem>
      ))
    );

  const currentTitle = currentItem?.label ?? shellView.title;

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        backgroundColor: "background.default",
      }}
    >
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        sx={{
          width: { md: `calc(100% - ${drawerWidth}px)` },
          ml: { md: `${drawerWidth}px` },
          borderBottom: "1px solid",
          borderColor: "divider",
          backgroundColor: "background.paper",
          backdropFilter: "blur(14px)",
          boxShadow: shadowTokens.appBar,
        }}
      >
        <Toolbar sx={{ gap: 1.5, px: { xs: 1.5, md: 3 } }}>
          <IconButton
            color="inherit"
            edge="start"
            aria-label="Open workspace navigation"
            onClick={() => setMobileOpen(true)}
            sx={{ display: { md: "none" } }}
          >
            <MenuRoundedIcon />
          </IconButton>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography sx={{ fontSize: ".62rem", color: "text.secondary", mb: .3 }}>{shellView.scopeLabel}</Typography>
            <Typography variant="subtitle1" sx={{ lineHeight: 1.1, fontWeight: 800, fontSize: ".85rem" }} noWrap>
              {currentTitle}
            </Typography>
          </Box>
          <WorkspaceSearch sections={visibleSections} />
          <Stack direction="row" spacing={.75} alignItems="center">
            <IconButton
              color="inherit"
              aria-label="Open notifications"
              onClick={(event) => setNotificationAnchorEl(event.currentTarget)}
            >
              <Badge
                color="secondary"
                badgeContent={platformAdmin ? 0 : unreadCount}
                max={99}
              >
                <NotificationsRoundedIcon />
              </Badge>
            </IconButton>
            <Chip
              label={workspaceLabel}
              color="primary"
              variant="outlined"
              sx={{ display: { xs: "none", lg: "inline-flex" }, bgcolor: "action.hover", borderRadius: 1.5 }}
            />
            <Button
              color="inherit"
              aria-label="Open account menu"
              onClick={(event) => setUserMenuAnchorEl(event.currentTarget)}
              startIcon={
                <Avatar sx={{ width: 26, height: 26, bgcolor: "primary.main", fontSize: ".72rem" }}>
                  {getInitials(displayName)}
                </Avatar>
              }
              endIcon={<MoreHorizRoundedIcon />}
              sx={{ borderLeft: "1px solid", borderColor: "divider", borderRadius: 0, pl: { xs: 1, sm: 2 }, ml: .25, minWidth: 0, "& .MuiButton-endIcon": { display: { xs: "none", sm: "inline-flex" } } }}
            >
              <Box component="span" sx={{ display: { xs: "none", sm: "inline" }, maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: ".78rem" }}>{displayName}</Box>
            </Button>
          </Stack>
        </Toolbar>
      </AppBar>

      <Menu
        anchorEl={notificationAnchorEl}
        open={Boolean(notificationAnchorEl)}
        onClose={() => setNotificationAnchorEl(null)}
        PaperProps={{ sx: { width: 360, maxWidth: "calc(100vw - 24px)" } }}
      >
        <Box sx={{ px: 2, py: 1.5 }}>
          <Typography variant="subtitle1">Notifications</Typography>
          <Typography variant="body2" color="text.secondary">
            {platformAdmin
              ? "Notifications are available for company and portal workspaces."
              : `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`}
          </Typography>
        </Box>
        <Divider />
        {notificationMenuContent}
        <Divider />
        <MenuItem
          onClick={() => {
            setNotificationAnchorEl(null);
            navigate(notificationTarget);
          }}
        >
          View all notifications
        </MenuItem>
      </Menu>

      <Menu
        anchorEl={userMenuAnchorEl}
        open={Boolean(userMenuAnchorEl)}
        onClose={() => setUserMenuAnchorEl(null)}
        PaperProps={{ sx: { width: 320, maxWidth: "calc(100vw - 24px)" } }}
      >
        <Box sx={{ px: 2, py: 1.75 }}>
          <Typography variant="subtitle1">{displayName}</Typography>
          <Typography variant="body2" color="text.secondary">
            {session?.identity.email}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {workspaceLabel}
          </Typography>
        </Box>
        <Divider />
        <Box sx={{ px: 2, py: 1.5 }}>
          <Chip
            label={
              (session?.identity.roles ?? []).map(getRoleLabel).join(", ") ||
              "No roles"
            }
            color="secondary"
            variant="outlined"
          />
        </Box>
        <Divider />
        <MenuItem
          component={RouterLink}
          to={workspaceHomePath}
          onClick={() => setUserMenuAnchorEl(null)}
        >
          Workspace home
        </MenuItem>
        {profilePath ? (
          <MenuItem
            component={RouterLink}
            to={profilePath}
            onClick={() => setUserMenuAnchorEl(null)}
          >
            {profilePath.includes("/settings")
              ? "Workspace settings"
              : "My profile"}
          </MenuItem>
        ) : null}
        {!platformAdmin ? (
          <>
            <Divider />
            <MenuItem
              component="a"
              href={env.publicSiteUrl}
              onClick={() => setUserMenuAnchorEl(null)}
            >
              View public site
            </MenuItem>
            <MenuItem
              component="a"
              href={env.publicSiteUrl + "/contact#request-demo"}
              onClick={() => setUserMenuAnchorEl(null)}
            >
              Request a demo
            </MenuItem>
          </>
        ) : null}
        <Divider />
        <MenuItem
          onClick={() => {
            setUserMenuAnchorEl(null);
            signOut();
            navigate("/login", { replace: true });
          }}
        >
          <ListItemIcon>
            <LogoutRoundedIcon fontSize="small" />
          </ListItemIcon>
          Sign out
        </MenuItem>
      </Menu>

      <Box
        component="nav"
        sx={{ width: { md: drawerWidth }, flexShrink: { md: 0 } }}
      >
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: "block", md: "none" },
            "& .MuiDrawer-paper": {
              boxSizing: "border-box",
              width: drawerWidth,
              borderRadius: 0,
            },
          }}
        >
          {drawer}
        </Drawer>
        <Drawer
          variant="permanent"
          open
          sx={{
            display: { xs: "none", md: "block" },
            "& .MuiDrawer-paper": {
              boxSizing: "border-box",
              width: drawerWidth,
              borderRight: "1px solid",
              borderColor: "divider",
              backgroundColor: sidebar.background,
              borderRadius: 0,
            },
          }}
        >
          {drawer}
        </Drawer>
      </Box>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          width: { md: `calc(100% - ${drawerWidth}px)` },
          display: "flex",
          flexDirection: "column",
          minWidth: 0,
        }}
      >
        <Toolbar />
        <Container
          maxWidth={false}
          sx={{
            px: spacingTokens.appShellContainerX,
            py: spacingTokens.appShellContainerY,
            width: "100%",
            flexGrow: 1,
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          <Box sx={{ flexGrow: 1, minHeight: 0 }}>
            <Suspense
              fallback={
                <LoadingState
                  title="Loading workspace"
                  description="Please wait while the selected workspace view is prepared."
                  minHeight={360}
                />
              }
            >
              <AppErrorBoundary key={location.pathname}>
                <Outlet />
              </AppErrorBoundary>
            </Suspense>
          </Box>

          <Box component="footer" sx={{ borderTop: "1px solid", borderColor: "divider", pt: 1.25, pb: .4 }}>
            <Stack
              direction={{ xs: "column", md: "row" }}
              spacing={1}
              justifyContent="space-between"
            >
              <Typography variant="caption" color="text.secondary">
                {branding?.displayName || "Transport Platform"} authenticated
                workspace for {workspaceLabel.toLowerCase()}.
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Support:{" "}
                {branding?.supportEmail || "support@bakaroo.com"}
              </Typography>
            </Stack>
          </Box>
        </Container>
      </Box>
    </Box>
  );
}
