import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Database,
  FileSearch,
  GitBranch,
  Home,
  LayoutDashboard,
  Map as MapIcon,
  RefreshCw,
  Sparkles,
  UserRound,
} from "lucide-react";
import { AISettingsCard } from "@/components/AISettingsCard";
import { FeaturedCrmDemoSection } from "@/components/ui/featured-crm-demo-section";
import {
  AppShell,
  GlassButton,
  GlassPanel,
  MacDock,
  MacMenuBar,
  MacWindow,
  type MacDockItem,
} from "@/components/ui/glass";
import { ShinyButton } from "@/components/ui/shiny-button";
import {
  API_URL,
  api,
  clearToken,
  errorMessage,
  isUnauthorized,
  readToken,
  saveToken,
} from "@/lib/api";
import {
  createWorkspaceFromScan,
  listWorkspaces,
  type WorkspaceSummary,
} from "@/lib/workspaces";

type Profile = {
  id: string;
  email: string;
  name: string;
  picture?: string | null;
  plan: string;
};

type GithubStatus = {
  connected: boolean;
  login?: string | null;
  scopes?: string | null;
};

type Repo = {
  full_name: string;
  private: boolean;
  default_branch: string;
  language?: string | null;
  updated_at?: string | null;
};

type FindingSolution = {
  title: string;
  summary: string;
  pros: string[];
  cons: string[];
  effort: string;
  recommended?: boolean;
};

type Finding = {
  id?: string;
  rule_id: string;
  severity: string;
  title: string;
  message: string;
  file_path: string;
  line: number;
  column?: number;
  evidence?: string;
  explanation?: string;
  impact?: string;
  suggested_fix?: string | null;
  best_action?: string | null;
  solutions?: FindingSolution[];
};

type Device = {
  device_code: string;
  user_code: string;
  verification_uri: string;
  interval?: number;
  expires_in?: number;
};

type Scan = {
  id: string;
  owner: string;
  repo: string;
  ref?: string | null;
  source?: string;
  status: string;
  file_count: number;
  finding_count: number;
  started_at?: string;
  graph_available?: boolean;
  findings?: Finding[];
};

type SchemaScan = {
  id: string;
  owner: string;
  repo: string;
  source: string;
  status: string;
  table_count: number;
  relationship_count: number;
  started_at?: string;
  tables?: SchemaTable[];
  relationships?: SchemaRelationship[];
  warnings?: string[];
};

type SchemaColumn = {
  name: string;
  data_type: string;
  nullable: boolean;
  default?: string | null;
};

type SchemaTable = {
  schema: string;
  name: string;
  primary_key: string[];
  columns: SchemaColumn[];
  foreign_keys?: { column: string; references_table: string; references_column: string }[];
  indexes?: { name: string; columns: string[] }[];
};

type SchemaRelationship = {
  from_table: string;
  from_column: string;
  to_table: string;
  to_column: string;
};

type SchemaMatch = {
  schema: string;
  table: string;
  matched_columns: string[];
  columns: SchemaColumn[];
  relationships: SchemaRelationship[];
  confidence: string;
};

function formatDate(value?: string): string {
  if (!value) return "unknown time";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function severityClass(severity: string): string {
  switch (severity.toLowerCase()) {
    case "critical":
      return "border-red-400/30 bg-red-500/10 text-red-200";
    case "warning":
      return "border-amber-400/30 bg-amber-500/10 text-amber-200";
    default:
      return "border-white/[0.14] bg-white/[0.04] text-white/60";
  }
}

function initialFor(name?: string | null, email?: string | null): string {
  const source = (name || email || "C").trim();
  return source.charAt(0).toUpperCase() || "C";
}

export function DashboardPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const token = readToken();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileName, setProfileName] = useState("");
  const [github, setGithub] = useState<GithubStatus | null>(null);
  const [repos, setRepos] = useState<Repo[]>([]);
  const [scans, setScans] = useState<Scan[]>([]);
  const [schemaScans, setSchemaScans] = useState<SchemaScan[]>([]);
  const [selectedRepo, setSelectedRepo] = useState("");
  const [scan, setScan] = useState<Scan | null>(null);
  const [scanning, setScanning] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [device, setDevice] = useState<Device | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [reposLoading, setReposLoading] = useState(false);
  const [openingScanId, setOpeningScanId] = useState<string | null>(null);
  const [maps, setMaps] = useState<WorkspaceSummary[]>([]);
  const [openingMapId, setOpeningMapId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState("overview");

  const [schemaSql, setSchemaSql] = useState("");
  const [schema, setSchema] = useState<SchemaScan | null>(null);
  const [schemaScanning, setSchemaScanning] = useState(false);
  const [schemaError, setSchemaError] = useState<string | null>(null);
  const [tableQuery, setTableQuery] = useState("");
  const [tableMatches, setTableMatches] = useState<SchemaMatch[] | null>(null);
  const [findingFilter, setFindingFilter] = useState<"all" | "critical" | "warning">("all");

  async function loadDashboard() {
    if (!token) {
      navigate("/login", { replace: true });
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [me, status, scanHistory, schemaHistory, mapHistory] = await Promise.all([
        api<Profile>("/auth/me", token),
        api<GithubStatus>("/github/status", token),
        api<{ scans: Scan[] }>("/github/scans", token),
        api<{ scans: SchemaScan[] }>("/schema/scans", token),
        listWorkspaces(token),
      ]);
      setProfile(me);
      setProfileName(me.name);
      setGithub(status);
      setScans(scanHistory.scans);
      setSchemaScans(schemaHistory.scans);
      setMaps(mapHistory.workspaces);
      const latest = scanHistory.scans[0];
      if (latest) {
        // The scan list omits findings. Load the latest scan detail so the
        // overview shows real evidence and counts on first paint.
        try {
          const detail = await api<Scan>(`/github/scans/${latest.id}`, token);
          setScan((current) => current ?? detail);
        } catch (err) {
          if (isUnauthorized(err)) {
            clearToken();
            navigate("/login", { replace: true });
            return;
          }
          // Keep the list usable. Opening the scan later retries this request.
        }
      }
      if (status.connected) {
        setReposLoading(true);
        try {
          const repoResponse = await api<{ repositories: Repo[] }>("/github/repos", token);
          setRepos(repoResponse.repositories);
        } catch (err) {
          setRepos([]);
          if (isUnauthorized(err)) {
            clearToken();
            navigate("/login", { replace: true });
            return;
          }
          setError(errorMessage(err, "GitHub repositories could not be loaded."));
        } finally {
          setReposLoading(false);
        }
      }
    } catch (err) {
      if (isUnauthorized(err)) {
        clearToken();
        navigate("/login", { replace: true });
        return;
      }
      setError(errorMessage(err, "The dashboard could not load."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
    // The token is read once when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Links such as /dashboard#ai-settings open the right section.
  useEffect(() => {
    if (loading || !profile) return;
    const hash = location.hash.replace("#", "");
    if (!hash) return;
    const timer = window.setTimeout(() => {
      document.getElementById(hash)?.scrollIntoView({ block: "start" });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [loading, profile, location.hash]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !profileName.trim()) return;
    setSavingProfile(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await api<Profile>("/auth/me", token, {
        method: "PATCH",
        body: JSON.stringify({ name: profileName.trim(), picture: profile?.picture ?? null }),
      });
      setProfile(updated);
      setProfileName(updated.name);
      setNotice("Profile updated.");
    } catch (err) {
      setError(errorMessage(err, "The profile could not be updated."));
    } finally {
      setSavingProfile(false);
    }
  }

  async function deleteAccount() {
    if (!token) return;
    const confirmed = window.confirm(
      "Delete your Codle account and all saved scans, findings, AI settings and the GitHub grant? This cannot be undone."
    );
    if (!confirmed) return;
    setDeletingAccount(true);
    setError(null);
    setNotice(null);
    try {
      await api<void>("/auth/me", token, { method: "DELETE" });
      clearToken();
      navigate("/login", { replace: true });
    } catch (err) {
      setError(errorMessage(err, "The account could not be deleted."));
      setDeletingAccount(false);
    }
  }

  async function connectGithub() {
    if (!token) return;
    setConnecting(true);
    setError(null);
    setNotice(null);
    try {
      // Prefer the device flow: GitHub never redirects back to the app, so it
      // works on every host and does not depend on a callback URL match.
      const response = await fetch(`${API_URL}/github/device/start`);
      let body: Partial<Device> = {};
      try {
        body = (await response.json()) as Partial<Device>;
      } catch {
        body = {};
      }
      if (response.ok && body.device_code && body.user_code && body.verification_uri) {
        setDevice(body as Device);
        setConnecting(false);
        return;
      }
      // Device flow is off for this GitHub app. Fall back to the redirect flow.
      const origin = encodeURIComponent(window.location.origin);
      const start = await fetch(`${API_URL}/github/start?origin=${origin}`);
      const startBody = (await start.json().catch(() => ({}))) as {
        authorize_url?: string;
        detail?: string;
      };
      if (!start.ok || !startBody.authorize_url) {
        throw new Error(startBody.detail ?? `GitHub sign-in could not start (${start.status}).`);
      }
      window.location.assign(startBody.authorize_url);
    } catch (err) {
      setError(errorMessage(err, "GitHub sign-in could not start."));
      setConnecting(false);
    }
  }

  // Wait for the GitHub device approval, then replace the session and reload.
  useEffect(() => {
    if (!device) return;
    let stopped = false;
    let timer: number | undefined;
    const interval = Math.max(5, device.interval ?? 5) * 1000;
    const deviceCode = device.device_code;
    const expiresAt = Date.now() + (device.expires_in ?? 900) * 1000;

    async function poll() {
      if (stopped) return;
      if (Date.now() > expiresAt) {
        stopped = true;
        setDevice(null);
        setConnecting(false);
        setError("The GitHub code expired. Select Connect GitHub again for a new code.");
        return;
      }
      let response: Response;
      try {
        response = await fetch(
          `${API_URL}/github/device/poll?device_code=${encodeURIComponent(deviceCode)}`
        );
      } catch {
        // A network drop is not a denial. Try again on the next tick.
        if (!stopped) timer = window.setTimeout(poll, interval);
        return;
      }
      if (stopped) return;
      let body: { access_token?: string; detail?: string; status?: string } = {};
      try {
        body = (await response.json()) as typeof body;
      } catch {
        body = {};
      }
      if (stopped) return;
      if (body.access_token) {
        stopped = true;
        setDevice(null);
        setConnecting(false);
        saveToken(body.access_token);
        // Reload so every section (repositories, history, AI settings) reads
        // the refreshed session and the new GitHub connection.
        window.location.reload();
        return;
      }
      if (!response.ok) {
        stopped = true;
        setDevice(null);
        setConnecting(false);
        setError(body.detail ?? `GitHub sign-in failed (HTTP ${response.status}).`);
        return;
      }
      if (!body.status) {
        stopped = true;
        setDevice(null);
        setConnecting(false);
        setError("The server sent an unexpected reply. Try again.");
        return;
      }
      timer = window.setTimeout(poll, interval);
    }

    timer = window.setTimeout(poll, interval);
    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [device]);

  async function disconnectGithub() {
    if (!token) return;
    setDisconnecting(true);
    setError(null);
    setNotice(null);
    try {
      await api<void>("/github/disconnect", token, { method: "POST" });
      setGithub({ connected: false, login: null, scopes: null });
      setRepos([]);
      setSelectedRepo("");
      setNotice("GitHub access was disconnected.");
    } catch (err) {
      setError(errorMessage(err, "GitHub disconnect failed."));
    } finally {
      setDisconnecting(false);
    }
  }

  async function runGithubScan() {
    if (!token || !selectedRepo) {
      setError("Select an authorized repository first.");
      return;
    }
    const [owner, repo] = selectedRepo.split("/");
    if (!owner || !repo) {
      setError("The selected repository name is invalid.");
      return;
    }
    setScanning(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api<Scan>("/github/scan", token, {
        method: "POST",
        body: JSON.stringify({ owner, repo }),
      });
      setScan(result);
      setScans((current) => [result, ...current.filter((item) => item.id !== result.id)]);
      setNotice(
        `Scan complete: ${result.file_count} files read and ${result.finding_count} findings stored.${
          result.graph_available ? " The visual map is ready to open." : ""
        }`
      );
    } catch (err) {
      setError(errorMessage(err, "The repository scan failed."));
    } finally {
      setScanning(false);
    }
  }

  async function openScan(id: string) {
    if (!token) return;
    setOpeningScanId(id);
    setError(null);
    try {
      const detail = await api<Scan>(`/github/scans/${id}`, token);
      setScan(detail);
      setNotice(null);
    } catch (err) {
      setError(errorMessage(err, "The scan could not be opened."));
    } finally {
      setOpeningScanId(null);
    }
  }

  async function openMapFromScan(scanId: string) {
    if (!token) return;
    setOpeningMapId(scanId);
    setError(null);
    try {
      // One map per scan: reuse it when it already exists.
      const existing = maps.find((item) => item.scan_id === scanId);
      if (existing) {
        navigate(`/workspaces/${existing.id}`);
        return;
      }
      const created = await createWorkspaceFromScan(token, scanId);
      setMaps((current) => [created, ...current]);
      navigate(`/workspaces/${created.id}`);
    } catch (err) {
      if (isUnauthorized(err)) {
        clearToken();
        navigate("/login", { replace: true });
        return;
      }
      setError(errorMessage(err, "The visual map could not be created."));
      setOpeningMapId(null);
    }
  }

  async function runSchemaScan() {
    if (!token) return;
    if (!schemaSql.trim()) {
      setSchemaError("Paste SQL migration text before scanning.");
      return;
    }
    setSchemaScanning(true);
    setSchemaError(null);
    setTableMatches(null);
    try {
      const result = await api<SchemaScan>("/schema/scan", token, {
        method: "POST",
        body: JSON.stringify({ sql: schemaSql }),
      });
      setSchema(result);
      setSchemaScans((current) => [result, ...current.filter((item) => item.id !== result.id)]);
      setNotice(
        `Schema scan complete: ${result.table_count} table${result.table_count === 1 ? "" : "s"} and ${result.relationship_count} relationship${result.relationship_count === 1 ? "" : "s"}.`
      );
    } catch (err) {
      setSchemaError(errorMessage(err, "The schema scan failed."));
    } finally {
      setSchemaScanning(false);
    }
  }

  async function findTables() {
    if (!token || !tableQuery.trim()) return;
    setSchemaError(null);
    try {
      const result = await api<{ matches: SchemaMatch[] }>("/schema/find", token, {
        method: "POST",
        body: JSON.stringify({ query: tableQuery.trim(), scan_id: schema?.id }),
      });
      setTableMatches(result.matches);
    } catch (err) {
      setSchemaError(errorMessage(err, "Table search failed."));
    }
  }

  function logout() {
    clearToken();
    navigate("/login", { replace: true });
  }

  function goToSection(id: string) {
    setActiveSection(id);
    const target = document.getElementById(id);
    if (!target) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  const visibleFindings = (scan?.findings ?? []).filter((finding) => {
    if (findingFilter === "all") return true;
    return finding.severity.toLowerCase() === findingFilter;
  });

  const sectionNav = [
    { id: "overview", label: "Overview", icon: <LayoutDashboard />, count: null },
    { id: "maps", label: "Visual maps", icon: <MapIcon />, count: maps.length || null },
    { id: "github-scan", label: "GitHub scans", icon: <GitBranch />, count: scans.length || null },
    {
      id: "scan-detail",
      label: "Scan detail",
      icon: <FileSearch />,
      count: scan?.findings ? scan.findings.length : null,
    },
    { id: "ai-settings", label: "AI providers", icon: <Sparkles />, count: null },
    {
      id: "database-schema",
      label: "Database schema",
      icon: <Database />,
      count: schemaScans.length || null,
    },
    { id: "account", label: "Account", icon: <UserRound />, count: null },
  ];

  const dockItems: MacDockItem[] = [
    ...sectionNav.map((item) => ({
      label: item.label,
      icon: item.icon,
      onClick: () => goToSection(item.id),
      active: activeSection === item.id,
    })),
    { label: "Codle home", icon: <Home />, href: "/", dividerBefore: true },
  ];

  if (!token) return null;

  return (
    <AppShell className="mac-desktop min-h-screen text-neutral-100">
      <MacMenuBar
        homeHref="/dashboard"
        items={[
          { label: "Workspace", onClick: () => goToSection("overview") },
          { label: "Maps", onClick: () => goToSection("maps") },
          { label: "GitHub", onClick: () => goToSection("github-scan") },
          { label: "AI", onClick: () => goToSection("ai-settings") },
          { label: "Schema", onClick: () => goToSection("database-schema") },
          { label: "Account", onClick: () => goToSection("account") },
        ]}
        right={
          <>
            <span className="hidden sm:block">
              <span className="mac-menubar-status">
                <i className={github?.connected ? "" : "is-idle"} />
                {github?.connected ? "GitHub connected" : "GitHub not connected"}
              </span>
            </span>
            <span className="hidden text-[11.5px] text-white/60 lg:inline">
              {profile?.email}
            </span>
          </>
        }
      />

      <div className="mac-stage">
        <MacWindow
          className="mac-workspace-window"
          aria-label="Codle workspace"
          title={
            <>
              <strong>Codle</strong>
              <span className="mac-title-sep">/</span>
              <span className="mac-title-page">Workspace</span>
            </>
          }
          toolbar={
            <>
              <span className="mac-avatar mac-avatar--sm" aria-hidden="true">
                {initialFor(profile?.name, profile?.email)}
              </span>
              <GlassButton
                size="sm"
                className="mac-toolbar-btn"
                aria-label="Refresh workspace"
                onClick={() => void loadDashboard()}
                disabled={loading}
              >
                <RefreshCw className={`size-3.5 ${loading ? "animate-spin-slow" : ""}`} aria-hidden="true" />
                <span className="hidden sm:inline">Refresh</span>
              </GlassButton>
              <GlassButton variant="ghost" size="sm" className="mac-toolbar-btn" onClick={logout}>
                Sign out
              </GlassButton>
            </>
          }
          sidebar={
            <>
              <div className="mac-sidebar-profile">
                <span className="mac-avatar" aria-hidden="true">
                  {initialFor(profile?.name, profile?.email)}
                </span>
                <div className="min-w-0">
                  <p className="mac-sidebar-name">{profile?.name || "Your workspace"}</p>
                  <p className="mac-sidebar-mail">{profile?.email || "Signed in"}</p>
                </div>
              </div>

              <div className="mac-sidebar-nav-wrap">
                <p className="mac-sidebar-label">Workspace</p>
                <nav className="mac-sidebar-nav" aria-label="Workspace sections">
                  {sectionNav.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`mac-nav-item${activeSection === item.id ? " is-active" : ""}`}
                      aria-current={activeSection === item.id ? "location" : undefined}
                      onClick={() => goToSection(item.id)}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                      {item.count !== null ? (
                        <span className="mac-nav-count">{item.count}</span>
                      ) : null}
                    </button>
                  ))}
                </nav>
              </div>

              <div className="mac-sidebar-card">
                <h3>Workspace status</h3>
                <div className="mac-meta-row">
                  <span>Plan</span>
                  <b>{profile?.plan ?? "free"}</b>
                </div>
                <div className="mac-meta-row">
                  <span>GitHub</span>
                  <b>
                    <span
                      className={`mac-signal-dot${github?.connected ? "" : " is-idle"}`}
                      aria-hidden="true"
                    />
                    {github?.connected ? "Connected" : "Not connected"}
                  </b>
                </div>
                <div className="mac-meta-row">
                  <span>Repo scans</span>
                  <b>{scans.length}</b>
                </div>
                <div className="mac-meta-row">
                  <span>Schema scans</span>
                  <b>{schemaScans.length}</b>
                </div>
              </div>
            </>
          }
        >
          <div className="px-5 py-6 sm:px-7 sm:py-7 lg:px-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-white/50">
                  Workspace
                </p>
                <h1 className="mt-1.5 text-[26px] font-medium tracking-tight text-white sm:text-[30px]">
                  {profile?.name ? `${profile.name}'s workspace` : "Your workspace"}
                </h1>
                <p className="mt-2 max-w-2xl text-sm text-white/55">
                  Real repository scans and SQL schema scans. Nothing on this page is sample data.
                </p>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="glass-alert glass-alert--error mt-5 flex flex-wrap items-center justify-between gap-3 p-3 text-sm text-red-200"
              >
                <span>{error}</span>
                {!loading && (
                  <GlassButton variant="danger" size="sm" onClick={() => void loadDashboard()}>
                    Retry
                  </GlassButton>
                )}
              </div>
            )}
            {notice && (
              <div
                role="status"
                className="glass-alert glass-alert--success mt-5 p-3 text-sm text-emerald-200"
              >
                {notice}
              </div>
            )}
            {loading && (
              <div className="mt-6 flex items-center gap-3 text-sm text-white/55" role="status">
                <span className="size-2 animate-pulse rounded-full bg-emerald-300" aria-hidden="true" />
                Loading your workspace…
              </div>
            )}

            {!loading && (
              <>
                <div id="overview" className="scroll-mt-20">
                  <FeaturedCrmDemoSection
                    plan={profile?.plan ?? "free"}
                    githubConnected={Boolean(github?.connected)}
                    githubLogin={github?.login ?? null}
                    scansCount={scans.length}
                    latestScan={scans[0] ?? null}
                    selectedScan={scan}
                    schemaScansCount={schemaScans.length}
                    latestSchema={schemaScans[0] ?? null}
                    onScanAnother={() => goToSection("github-scan")}
                  />
                </div>

                <GlassPanel id="maps" className="mt-8 scroll-mt-20 p-5 sm:p-6">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-white/50">
                        Visual map
                      </p>
                      <h2 className="mt-1 text-lg font-medium text-white">
                        Turn a repository scan into an editable map
                      </h2>
                      <p className="mt-1 max-w-2xl text-sm leading-relaxed text-neutral-400">
                        Codle builds boards from real files, imports, routes, env names and SQL
                        tables. Move cards, add notes and link ideas. Code changes start only from a
                        reviewed proposal you approve.
                      </p>
                    </div>
                    <ShinyButton
                      size="sm"
                      onClick={() => scan && void openMapFromScan(scan.id)}
                      disabled={!scan?.graph_available || openingMapId === scan?.id}
                    >
                      <MapIcon className="size-3.5" />
                      {openingMapId === scan?.id
                        ? "Preparing map…"
                        : scan?.graph_available
                          ? "Open map for selected scan"
                          : "Select a new scan first"}
                    </ShinyButton>
                  </div>
                  {maps.length === 0 ? (
                    <p className="mt-4 text-sm text-white/50">
                      No visual maps yet. Run a repository scan, then open its map here. Scans made
                      before the graph update need a fresh scan.
                    </p>
                  ) : (
                    <ul className="mt-4 divide-y divide-white/[0.08] border-y border-white/[0.08]">
                      {maps.map((item) => (
                        <li
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-white">{item.name}</p>
                            <p className="mt-0.5 text-xs text-white/50">
                              {item.source === "local" ? "Local folder" : "GitHub"} ·{" "}
                              {item.board_count ?? 0} boards · {item.card_count ?? 0} cards
                              {item.out_of_sync_count
                                ? ` · ${item.out_of_sync_count} out of sync`
                                : ""}
                              {item.pending_proposal_count
                                ? ` · ${item.pending_proposal_count} open proposal${item.pending_proposal_count === 1 ? "" : "s"}`
                                : ""}
                            </p>
                          </div>
                          <GlassButton size="sm" onClick={() => navigate(`/workspaces/${item.id}`)}>
                            Open map
                          </GlassButton>
                        </li>
                      ))}
                    </ul>
                  )}
                </GlassPanel>

                <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
                  <GlassPanel id="github-scan" className="scroll-mt-20 p-5 sm:p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-white/50">
                          GitHub
                        </p>
                        <h2 className="mt-1 text-lg font-medium text-white">
                          {github?.connected
                            ? `Connected as ${github.login}`
                            : "GitHub is not connected"}
                        </h2>
                      </div>
                      {github?.connected && (
                        <GlassButton
                          variant="ghost"
                          size="sm"
                          onClick={() => void disconnectGithub()}
                          disabled={disconnecting}
                        >
                          {disconnecting ? "Disconnecting…" : "Disconnect"}
                        </GlassButton>
                      )}
                    </div>

                    {!github?.connected ? (
                      <>
                        <p className="mt-3 text-sm leading-relaxed text-neutral-400">
                          Authorize Codle to list repositories and scan real source. The GitHub
                          grant is stored on the backend, never in this browser.
                        </p>
                        {device ? (
                          <div className="mt-5 rounded-xl border border-white/[0.1] bg-white/[0.03] p-4">
                            <p className="text-sm text-neutral-300">Open GitHub and enter this code:</p>
                            <p className="mt-2 select-all font-mono text-2xl tracking-[0.2em] text-white">
                              {device.user_code}
                            </p>
                            <a
                              href={
                                device.verification_uri.startsWith("http")
                                  ? device.verification_uri
                                  : `https://${device.verification_uri}`
                              }
                              target="_blank"
                              rel="noreferrer"
                              className="mt-3 inline-flex text-sm text-white underline underline-offset-4"
                            >
                              Open GitHub device page
                            </a>
                            <p className="mt-3 text-xs leading-relaxed text-white/55">
                              This panel updates by itself after you approve the code. The
                              code expires in about 15 minutes.
                            </p>
                            <GlassButton
                              variant="ghost"
                              size="sm"
                              className="mt-3"
                              onClick={() => {
                                setDevice(null);
                                setConnecting(false);
                              }}
                            >
                              Cancel
                            </GlassButton>
                          </div>
                        ) : (
                          <ShinyButton
                            size="sm"
                            className="mt-5"
                            onClick={() => void connectGithub()}
                            disabled={connecting}
                          >
                            {connecting ? "Opening GitHub…" : "Connect GitHub"}
                          </ShinyButton>
                        )}
                      </>
                    ) : (
                      <>
                        <label
                          htmlFor="repo"
                          className="mt-5 block text-xs font-medium text-white/65"
                        >
                          Authorized repository{reposLoading ? " (loading…)" : ""}
                        </label>
                        <select
                          id="repo"
                          value={selectedRepo}
                          onChange={(event) => setSelectedRepo(event.target.value)}
                          className="mt-2 h-10 w-full rounded-lg px-3 text-sm outline-none"
                        >
                          <option value="">Select a repository</option>
                          {repos.map((repo) => (
                            <option key={repo.full_name} value={repo.full_name}>
                              {repo.full_name}
                              {repo.private ? " (private)" : ""}
                            </option>
                          ))}
                        </select>
                        <ShinyButton
                          size="sm"
                          className="mt-3"
                          onClick={() => void runGithubScan()}
                          disabled={scanning || !selectedRepo}
                        >
                          {scanning ? "Scanning repository…" : "Scan selected repository"}
                        </ShinyButton>
                        {!reposLoading && repos.length === 0 && (
                          <p className="mt-3 text-xs text-white/50">
                            No repositories were returned by GitHub. Check the granted permissions.
                          </p>
                        )}
                      </>
                    )}

                    <div className="mt-6 border-t border-white/[0.08] pt-4">
                      <h3 className="text-sm font-medium text-white">Recent repository scans</h3>
                      {scans.length === 0 ? (
                        <p className="mt-2 text-sm text-white/50">No scans yet.</p>
                      ) : (
                        <ul className="mt-3 space-y-2">
                          {scans.slice(0, 6).map((item) => (
                            <li key={item.id} className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void openScan(item.id)}
                                disabled={openingScanId === item.id}
                                className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-lg border border-white/[0.09] bg-white/[0.025] px-3 py-2.5 text-left text-sm transition-colors hover:border-emerald-300/25 hover:bg-white/[0.055] disabled:opacity-60"
                              >
                                <span className="min-w-0 truncate text-neutral-200">
                                  {item.owner}/{item.repo}
                                </span>
                                <span className="shrink-0 text-xs text-white/50">
                                  {openingScanId === item.id
                                    ? "Opening…"
                                    : `${item.finding_count} findings`}
                                </span>
                              </button>
                              {item.graph_available && (
                                <GlassButton
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => void openMapFromScan(item.id)}
                                  disabled={openingMapId === item.id}
                                  aria-label={`Open visual map for ${item.owner}/${item.repo}`}
                                >
                                  <MapIcon className="size-3.5" />
                                  {openingMapId === item.id ? "…" : "Map"}
                                </GlassButton>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </GlassPanel>

                  <GlassPanel id="account" className="scroll-mt-20 p-5 sm:p-6">
                    <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-white/50">
                      Account
                    </p>
                    <dl className="mt-4 space-y-3 text-sm">
                      <div className="flex justify-between gap-4">
                        <dt className="text-white/50">Plan</dt>
                        <dd className="text-neutral-200">{profile?.plan ?? "free"}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-white/50">Repository scans</dt>
                        <dd className="text-neutral-200">{scans.length}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-white/50">Schema scans</dt>
                        <dd className="text-neutral-200">{schemaScans.length}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-white/50">Latest scan</dt>
                        <dd className="text-right text-neutral-200">
                          {scans[0] ? formatDate(scans[0].started_at) : "none"}
                        </dd>
                      </div>
                    </dl>
                    <form
                      onSubmit={(event) => void saveProfile(event)}
                      className="mt-5 border-t border-white/[0.08] pt-4"
                    >
                      <label htmlFor="profile-name" className="block text-xs text-white/50">
                        Display name
                      </label>
                      <div className="mt-2 flex gap-2">
                        <input
                          id="profile-name"
                          value={profileName}
                          onChange={(event) => setProfileName(event.target.value)}
                          maxLength={120}
                          className="h-9 min-w-0 flex-1 rounded-lg px-3 text-sm outline-none"
                        />
                        <GlassButton
                          type="submit"
                          size="sm"
                          disabled={
                            savingProfile || !profileName.trim() || profileName === profile?.name
                          }
                        >
                          {savingProfile ? "Saving…" : "Save"}
                        </GlassButton>
                      </div>
                    </form>
                    <div className="mt-4 border-t border-white/[0.08] pt-4">
                      <GlassButton
                        variant="danger"
                        size="sm"
                        onClick={() => void deleteAccount()}
                        disabled={deletingAccount}
                      >
                        {deletingAccount ? "Deleting account…" : "Delete account"}
                      </GlassButton>
                      <p className="mt-2 text-[11px] leading-relaxed text-white/50">
                        This removes your profile, GitHub grant, AI settings, repository scans and
                        schema scans. It cannot be undone.
                      </p>
                    </div>
                    <p className="mt-4 border-t border-white/[0.08] pt-4 text-xs leading-relaxed text-white/50">
                      Billing is not connected. Plan values are stored account data; no payment is
                      collected in this build.
                    </p>
                  </GlassPanel>
                </div>
              </>
            )}

            <GlassPanel id="scan-detail" className="mt-6 scroll-mt-20 p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-white/50">
                    Scan detail
                  </p>
                  <h2 className="mt-1 text-lg font-medium text-white">
                    {scan ? `${scan.owner}/${scan.repo}` : "Select a repository scan"}
                  </h2>
                  {scan && (
                    <p className="mt-1 text-xs text-white/50">
                      {scan.status} · {scan.file_count} files
                      {scan.source ? ` · ${scan.source}` : ""} · ref {scan.ref || "HEAD"}
                    </p>
                  )}
                </div>
                {scan && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {scan.graph_available && (
                      <GlassButton
                        size="sm"
                        variant="signal"
                        onClick={() => void openMapFromScan(scan.id)}
                        disabled={openingMapId === scan.id}
                      >
                        <MapIcon className="size-3.5" />
                        {openingMapId === scan.id ? "Preparing map…" : "Open visual map"}
                      </GlassButton>
                    )}
                    {(["all", "critical", "warning"] as const).map((filter) => (
                      <GlassButton
                        key={filter}
                        size="sm"
                        variant={findingFilter === filter ? "signal" : "ghost"}
                        onClick={() => setFindingFilter(filter)}
                      >
                        {filter}
                      </GlassButton>
                    ))}
                  </div>
                )}
              </div>
              {!scan ? (
                <p className="mt-4 text-sm text-white/50">
                  Run a repository scan or open a recent scan to see evidence-backed findings.
                </p>
              ) : visibleFindings.length === 0 ? (
                <p className="mt-4 text-sm text-white/50">No findings match this filter.</p>
              ) : (
                <>
                  {visibleFindings.length > 100 && (
                    <p className="mt-4 text-xs text-white/50">
                      Showing the first 100 of {visibleFindings.length} findings in this filter.
                    </p>
                  )}
                  <div className="mt-4 divide-y divide-white/[0.08] border-t border-white/[0.08]">
                    {visibleFindings.slice(0, 100).map((finding, index) => (
                      <article
                        key={`${finding.rule_id}-${finding.file_path}-${finding.line}-${index}`}
                        className="py-4"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] uppercase tracking-wider ${severityClass(finding.severity)}`}
                          >
                            {finding.severity}
                          </span>
                          <h3 className="text-sm font-medium text-white">{finding.title}</h3>
                          <code className="text-xs text-white/50">
                            {finding.file_path}:{finding.line}
                          </code>
                          <code className="text-[11px] text-white/35">{finding.rule_id}</code>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-neutral-400">
                          {finding.message}
                        </p>
                        {finding.evidence && (
                          <pre className="mt-2 overflow-x-auto rounded-lg border border-white/[0.09] bg-black/40 p-3 text-xs text-neutral-300">
                            {finding.evidence}
                          </pre>
                        )}
                        {finding.explanation && finding.explanation !== finding.message && (
                          <p className="mt-2 text-sm leading-relaxed text-neutral-400">
                            {finding.explanation}
                          </p>
                        )}
                        {finding.impact && (
                          <p className="mt-2 text-xs leading-relaxed text-amber-200/80">
                            Why it matters: {finding.impact}
                          </p>
                        )}
                        {(finding.best_action || finding.suggested_fix) && (
                          <p className="mt-2 text-xs leading-relaxed text-emerald-200/80">
                            Fix: {finding.best_action || finding.suggested_fix}
                          </p>
                        )}
                        {Array.isArray(finding.solutions) && finding.solutions.length > 0 && (
                          <details className="mt-2 rounded-lg border border-white/[0.09] bg-white/[0.02] p-3">
                            <summary className="cursor-pointer text-xs font-medium text-emerald-200/90">
                              Compare {finding.solutions.length} ways to fix this
                            </summary>
                            <ul className="mt-3 space-y-3">
                              {finding.solutions.map((solution) => (
                                <li
                                  key={solution.title}
                                  className="text-xs leading-relaxed text-neutral-400"
                                >
                                  <p className="flex flex-wrap items-center gap-2 font-medium text-white">
                                    {solution.title}
                                    {solution.recommended && (
                                      <span className="rounded border border-emerald-400/30 bg-emerald-400/10 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-emerald-200">
                                        Recommended
                                      </span>
                                    )}
                                    <span className="text-[10px] uppercase tracking-wider text-white/40">
                                      Effort: {solution.effort}
                                    </span>
                                  </p>
                                  <p className="mt-1">{solution.summary}</p>
                                  <p className="mt-1">Pro: {solution.pros.join(" ")}</p>
                                  <p>Con: {solution.cons.join(" ")}</p>
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </article>
                    ))}
                  </div>
                </>
              )}
            </GlassPanel>

            <div id="ai-settings" className="scroll-mt-20">
              <AISettingsCard token={token} />
            </div>

            <GlassPanel id="database-schema" className="mt-6 scroll-mt-20 p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-white/50">
                    Database schema
                  </p>
                  <h2 className="mt-1 text-lg font-medium text-white">
                    Inspect real SQL definitions
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm leading-relaxed text-neutral-400">
                    Paste PostgreSQL or Supabase migration SQL. Codle parses tables, columns,
                    primary keys, foreign keys and indexes. It does not connect to the database or
                    read rows.
                  </p>
                </div>
                <span className="rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 text-[10px] uppercase tracking-wider text-amber-200">
                  DDL only
                </span>
              </div>
              <textarea
                aria-label="SQL migration text"
                value={schemaSql}
                onChange={(event) => setSchemaSql(event.target.value)}
                rows={8}
                spellCheck={false}
                placeholder={"CREATE TABLE users (\n  id uuid PRIMARY KEY,\n  email text NOT NULL\n);"}
                className="mt-4 w-full resize-y rounded-lg bg-black/25 p-3 font-mono text-xs text-neutral-200 outline-none"
              />
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <ShinyButton
                  size="sm"
                  onClick={() => void runSchemaScan()}
                  disabled={schemaScanning}
                >
                  {schemaScanning ? "Scanning SQL…" : "Scan schema"}
                </ShinyButton>
                {schema && (
                  <span className="text-xs text-white/50">
                    {schema.table_count} table{schema.table_count === 1 ? "" : "s"} ·{" "}
                    {schema.relationship_count} relationship
                    {schema.relationship_count === 1 ? "" : "s"} · {schema.source}
                  </span>
                )}
              </div>
              {schemaError && (
                <p
                  role="alert"
                  className="glass-alert glass-alert--error mt-3 p-3 text-sm text-red-200"
                >
                  {schemaError}
                </p>
              )}

              {schema && (
                <>
                  <div className="mt-5 flex flex-col gap-2 border-t border-white/[0.08] pt-4 sm:flex-row">
                    <input
                      aria-label="Search tables"
                      value={tableQuery}
                      onChange={(event) => setTableQuery(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") void findTables();
                      }}
                      placeholder="Where is the users table?"
                      className="h-10 min-w-0 flex-1 rounded-lg px-3 text-sm outline-none"
                    />
                    <GlassButton
                      size="sm"
                      onClick={() => void findTables()}
                      disabled={!tableQuery.trim()}
                    >
                      Find tables
                    </GlassButton>
                  </div>

                  {tableMatches && (
                    <div className="mt-4">
                      <h3 className="text-sm font-medium text-white">Table matches</h3>
                      {tableMatches.length === 0 ? (
                        <p className="mt-2 text-sm text-white/50">No table matched that query.</p>
                      ) : (
                        <ul className="mt-3 space-y-3">
                          {tableMatches.map((match) => (
                            <li
                              key={`${match.schema}.${match.table}`}
                              className="rounded-lg border border-white/[0.09] bg-white/[0.025] p-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <code className="text-sm text-white">
                                  {match.schema}.{match.table}
                                </code>
                                <span className="text-xs text-white/50">
                                  {match.confidence} confidence
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-white/50">
                                {match.columns.length} columns
                                {match.matched_columns.length > 0
                                  ? ` · matches: ${match.matched_columns.join(", ")}`
                                  : ""}
                              </p>
                              {match.relationships.length > 0 && (
                                <p className="mt-1 text-xs text-white/50">
                                  Relations:{" "}
                                  {match.relationships
                                    .map(
                                      (rel) =>
                                        `${rel.from_table}.${rel.from_column} → ${rel.to_table}.${rel.to_column}`
                                    )
                                    .join("; ")}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {schema.tables && schema.tables.length > 0 && (
                    <div className="mt-5 overflow-x-auto border-t border-white/[0.08] pt-4">
                      <table className="w-full text-left text-xs">
                        <thead className="text-white/50">
                          <tr>
                            <th className="pb-2 pr-4 font-medium">Table</th>
                            <th className="pb-2 pr-4 font-medium">Columns</th>
                            <th className="pb-2 pr-4 font-medium">Primary key</th>
                            <th className="pb-2 font-medium">Foreign keys</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.08]">
                          {schema.tables.map((table) => (
                            <tr key={`${table.schema}.${table.name}`}>
                              <td className="py-2 pr-4 font-mono text-neutral-200">
                                {table.schema}.{table.name}
                              </td>
                              <td className="py-2 pr-4 text-neutral-400">
                                {table.columns.map((column) => column.name).join(", ")}
                              </td>
                              <td className="py-2 pr-4 text-neutral-400">
                                {table.primary_key.join(", ") || "—"}
                              </td>
                              <td className="py-2 text-neutral-400">
                                {(table.foreign_keys ?? [])
                                  .map(
                                    (fk) =>
                                      `${fk.column} → ${fk.references_table}.${fk.references_column}`
                                  )
                                  .join("; ") || "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </GlassPanel>

            {schemaScans.length > 0 && (
              <GlassPanel className="mt-6 p-5 sm:p-6">
                <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-white/50">
                  Schema history
                </p>
                <ul className="mt-3 divide-y divide-white/[0.08]">
                  {schemaScans.slice(0, 6).map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                    >
                      <span className="text-neutral-300">
                        {item.owner}/{item.repo}
                      </span>
                      <span className="text-xs text-white/50">
                        {item.table_count} table{item.table_count === 1 ? "" : "s"} ·{" "}
                        {item.relationship_count} relationship
                        {item.relationship_count === 1 ? "" : "s"} · {formatDate(item.started_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              </GlassPanel>
            )}

            <p className="mt-8 border-t border-white/[0.08] pt-4 text-xs leading-relaxed text-white/50">
              Findings are stored per user. This dashboard uses live API responses only; an empty
              workspace stays empty until you connect GitHub or scan SQL.
            </p>
          </div>
        </MacWindow>
      </div>

      <MacDock items={dockItems} />
    </AppShell>
  );
}
