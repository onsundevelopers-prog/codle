import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AISettingsCard } from "@/components/AISettingsCard";
import { BrandMark } from "@/components/Brand";
import { FeaturedCrmDemoSection } from "@/components/ui/featured-crm-demo-section";
import {
  API_URL,
  api,
  clearToken,
  errorMessage,
  isUnauthorized,
  readToken,
} from "@/lib/api";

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

type Finding = {
  id?: string;
  rule_id: string;
  severity: string;
  title: string;
  message: string;
  file_path: string;
  line: number;
  evidence?: string;
  explanation?: string;
  suggested_fix?: string | null;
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
      return "border-red-500/30 text-red-300";
    case "warning":
      return "border-amber-500/30 text-amber-300";
    default:
      return "border-white/[0.12] text-neutral-400";
  }
}

export function DashboardPage() {
  const navigate = useNavigate();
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
  const [disconnecting, setDisconnecting] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [reposLoading, setReposLoading] = useState(false);
  const [openingScanId, setOpeningScanId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
      const [me, status, scanHistory, schemaHistory] = await Promise.all([
        api<Profile>("/auth/me", token),
        api<GithubStatus>("/github/status", token),
        api<{ scans: Scan[] }>("/github/scans", token),
        api<{ scans: SchemaScan[] }>("/schema/scans", token),
      ]);
      setProfile(me);
      setProfileName(me.name);
      setGithub(status);
      setScans(scanHistory.scans);
      setSchemaScans(schemaHistory.scans);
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

  async function connectGithub() {
    if (!token) return;
    setConnecting(true);
    setError(null);
    try {
      const origin = encodeURIComponent(window.location.origin);
      const response = await fetch(`${API_URL}/github/start?origin=${origin}`);
      if (!response.ok) throw new Error(`GitHub sign-in could not start (${response.status}).`);
      const body = (await response.json()) as { authorize_url?: string };
      if (!body.authorize_url) throw new Error("GitHub sign-in URL is missing.");
      window.location.assign(body.authorize_url);
    } catch (err) {
      setError(errorMessage(err, "GitHub sign-in could not start."));
      setConnecting(false);
    }
  }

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
        `Scan complete: ${result.file_count} files read and ${result.finding_count} findings stored.`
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

  const visibleFindings = (scan?.findings ?? []).filter((finding) => {
    if (findingFilter === "all") return true;
    return finding.severity.toLowerCase() === findingFilter;
  });

  if (!token) return null;

  return (
    <div className="min-h-screen bg-black text-neutral-100">
      <header className="border-b border-white/[0.08] bg-black/90">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/dashboard" aria-label="Codle dashboard">
            <BrandMark />
          </Link>
          <div className="flex items-center gap-4 text-sm">
            <span className="hidden text-neutral-500 sm:inline">
              {profile?.email || "Signed in"}
            </span>
            <button type="button" onClick={logout} className="text-neutral-400 hover:text-white">
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-6 py-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">Workspace</p>
            <h1 className="mt-1 text-2xl font-medium tracking-tight text-white">
              {profile?.name ? `${profile.name}'s workspace` : "Your workspace"}
            </h1>
            <p className="mt-2 text-sm text-neutral-400">
              Real repository scans and SQL schema scans. Nothing on this page is sample data.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex h-9 items-center justify-center rounded-md border border-white/[0.12] px-4 text-sm text-neutral-300 hover:bg-white/[0.05]"
          >
            Refresh
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
          >
            <span>{error}</span>
            {!loading && (
              <button
                type="button"
                onClick={() => void loadDashboard()}
                className="shrink-0 rounded border border-red-500/30 px-2 py-1 text-xs text-red-200 hover:bg-red-500/10"
              >
                Retry
              </button>
            )}
          </div>
        )}
        {notice && (
          <div className="mt-5 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">
            {notice}
          </div>
        )}
        {loading && <p className="mt-8 text-sm text-neutral-500">Loading your workspace…</p>}

        {!loading && (
          <FeaturedCrmDemoSection
            plan={profile?.plan ?? "free"}
            githubConnected={Boolean(github?.connected)}
            githubLogin={github?.login ?? null}
            scansCount={scans.length}
            latestScan={scans[0] ?? null}
            selectedScan={scan}
            schemaScansCount={schemaScans.length}
            latestSchema={schemaScans[0] ?? null}
            onScanAnother={() =>
              document.getElementById("github-scan")?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              })
            }
          />
        )}

        {!loading && (
          <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <section
              id="github-scan"
              className="scroll-mt-6 rounded-xl border border-white/[0.12] bg-[#050505] p-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">GitHub</p>
                  <h2 className="mt-1 text-lg font-medium text-white">
                    {github?.connected ? `Connected as ${github.login}` : "GitHub is not connected"}
                  </h2>
                </div>
                {github?.connected && (
                  <button
                    type="button"
                    onClick={() => void disconnectGithub()}
                    disabled={disconnecting}
                    className="text-xs text-neutral-500 hover:text-red-300 disabled:opacity-50"
                  >
                    {disconnecting ? "Disconnecting…" : "Disconnect"}
                  </button>
                )}
              </div>

              {!github?.connected ? (
                <>
                  <p className="mt-3 text-sm leading-relaxed text-neutral-400">
                    Authorize Codle to list repositories and scan real source. The GitHub grant is
                    stored on the backend, never in this browser.
                  </p>
                  <button
                    type="button"
                    onClick={() => void connectGithub()}
                    disabled={connecting}
                    className="mt-5 inline-flex h-10 items-center justify-center rounded-md bg-white px-4 text-sm font-medium text-black hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {connecting ? "Opening GitHub…" : "Connect GitHub"}
                  </button>
                </>
              ) : (
                <>
                  <label htmlFor="repo" className="mt-5 block text-xs font-medium text-neutral-400">
                    Authorized repository{reposLoading ? " (loading…)" : ""}
                  </label>
                  <select
                    id="repo"
                    value={selectedRepo}
                    onChange={(event) => setSelectedRepo(event.target.value)}
                    className="mt-2 h-10 w-full rounded-md border border-white/[0.12] bg-black px-3 text-sm text-white outline-none focus:border-white/40"
                  >
                    <option value="">Select a repository</option>
                    {repos.map((repo) => (
                      <option key={repo.full_name} value={repo.full_name}>
                        {repo.full_name}{repo.private ? " (private)" : ""}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void runGithubScan()}
                    disabled={scanning || !selectedRepo}
                    className="mt-3 inline-flex h-10 items-center justify-center rounded-md bg-white px-4 text-sm font-medium text-black hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {scanning ? "Scanning repository…" : "Scan selected repository"}
                  </button>
                  {!reposLoading && repos.length === 0 && (
                    <p className="mt-3 text-xs text-neutral-500">
                      No repositories were returned by GitHub. Check the granted permissions.
                    </p>
                  )}
                </>
              )}

              <div className="mt-6 border-t border-white/[0.08] pt-4">
                <h3 className="text-sm font-medium text-white">Recent repository scans</h3>
                {scans.length === 0 ? (
                  <p className="mt-2 text-sm text-neutral-500">No scans yet.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {scans.slice(0, 6).map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => void openScan(item.id)}
                          disabled={openingScanId === item.id}
                          className="flex w-full items-center justify-between gap-3 rounded-md border border-white/[0.08] px-3 py-2 text-left text-sm hover:border-white/[0.2] disabled:opacity-60"
                        >
                          <span className="min-w-0 truncate text-neutral-300">{item.owner}/{item.repo}</span>
                          <span className="shrink-0 text-xs text-neutral-500">
                            {openingScanId === item.id ? "Opening…" : `${item.finding_count} findings`}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            <section className="rounded-xl border border-white/[0.12] bg-[#050505] p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">Account</p>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-neutral-500">Plan</dt>
                  <dd className="text-neutral-200">{profile?.plan ?? "free"}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-neutral-500">Repository scans</dt>
                  <dd className="text-neutral-200">{scans.length}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-neutral-500">Schema scans</dt>
                  <dd className="text-neutral-200">{schemaScans.length}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-neutral-500">Latest scan</dt>
                  <dd className="text-right text-neutral-200">
                    {scans[0] ? formatDate(scans[0].started_at) : "none"}
                  </dd>
                </div>
              </dl>
              <form onSubmit={(event) => void saveProfile(event)} className="mt-5 border-t border-white/[0.08] pt-4">
                <label htmlFor="profile-name" className="block text-xs text-neutral-500">
                  Display name
                </label>
                <div className="mt-2 flex gap-2">
                  <input
                    id="profile-name"
                    value={profileName}
                    onChange={(event) => setProfileName(event.target.value)}
                    maxLength={120}
                    className="h-9 min-w-0 flex-1 rounded-md border border-white/[0.12] bg-black px-3 text-sm text-white outline-none focus:border-white/40"
                  />
                  <button
                    type="submit"
                    disabled={savingProfile || !profileName.trim() || profileName === profile?.name}
                    className="inline-flex h-9 items-center rounded-md border border-white/[0.12] px-3 text-xs text-white hover:bg-white/[0.05] disabled:opacity-40"
                  >
                    {savingProfile ? "Saving…" : "Save"}
                  </button>
                </div>
              </form>
              <p className="mt-4 border-t border-white/[0.08] pt-4 text-xs leading-relaxed text-neutral-500">
                Billing is not connected. Plan values are stored account data; no payment is
                collected in this build.
              </p>
            </section>
          </div>
        )}

        <section className="mt-6 rounded-xl border border-white/[0.12] bg-[#050505] p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">Scan detail</p>
              <h2 className="mt-1 text-lg font-medium text-white">
                {scan ? `${scan.owner}/${scan.repo}` : "Select a repository scan"}
              </h2>
              {scan && (
                <p className="mt-1 text-xs text-neutral-500">
                  {scan.status} · {scan.file_count} files
                  {scan.source ? ` · ${scan.source}` : ""} · ref {scan.ref || "HEAD"}
                </p>
              )}
            </div>
            {scan && (
              <div className="flex gap-2 text-xs">
                {(["all", "critical", "warning"] as const).map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setFindingFilter(filter)}
                    className={`rounded border px-2 py-1 ${
                      findingFilter === filter
                        ? "border-white/30 text-white"
                        : "border-white/[0.08] text-neutral-500"
                    }`}
                  >
                    {filter}
                  </button>
                ))}
              </div>
            )}
          </div>
          {!scan ? (
            <p className="mt-4 text-sm text-neutral-500">
              Run a repository scan or open a recent scan to see evidence-backed findings.
            </p>
          ) : visibleFindings.length === 0 ? (
            <p className="mt-4 text-sm text-neutral-500">No findings match this filter.</p>
          ) : (
            <div className="mt-4 divide-y divide-white/[0.08] border-t border-white/[0.08]">
              {visibleFindings.slice(0, 100).map((finding, index) => (
                <article key={`${finding.rule_id}-${finding.file_path}-${finding.line}-${index}`} className="py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded border px-2 py-0.5 text-[10px] uppercase tracking-wider ${severityClass(finding.severity)}`}>
                      {finding.severity}
                    </span>
                    <h3 className="text-sm font-medium text-white">{finding.title}</h3>
                    <code className="text-xs text-neutral-500">
                      {finding.file_path}:{finding.line}
                    </code>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-400">{finding.message}</p>
                  {finding.evidence && (
                    <pre className="mt-2 overflow-x-auto rounded border border-white/[0.08] bg-black p-3 text-xs text-neutral-400">
                      {finding.evidence}
                    </pre>
                  )}
                  {finding.suggested_fix && (
                    <p className="mt-2 text-xs text-neutral-500">Suggested fix: {finding.suggested_fix}</p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        <AISettingsCard token={token} />

        <section className="mt-6 rounded-xl border border-white/[0.12] bg-[#050505] p-5">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">Database schema</p>
              <h2 className="mt-1 text-lg font-medium text-white">Inspect real SQL definitions</h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-neutral-400">
                Paste PostgreSQL or Supabase migration SQL. Codle parses tables, columns, primary
                keys, foreign keys and indexes. It does not connect to the database or read rows.
              </p>
            </div>
            <span className="rounded border border-amber-500/20 px-2 py-1 text-[10px] uppercase tracking-wider text-amber-400">
              DDL only
            </span>
          </div>
          <textarea
            value={schemaSql}
            onChange={(event) => setSchemaSql(event.target.value)}
            rows={8}
            spellCheck={false}
            placeholder={"CREATE TABLE users (\n  id uuid PRIMARY KEY,\n  email text NOT NULL\n);"}
            className="mt-4 w-full resize-y rounded-md border border-white/[0.12] bg-black p-3 font-mono text-xs text-neutral-200 outline-none focus:border-white/40"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void runSchemaScan()}
              disabled={schemaScanning}
              className="inline-flex h-10 items-center justify-center rounded-md bg-white px-4 text-sm font-medium text-black hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {schemaScanning ? "Scanning SQL…" : "Scan schema"}
            </button>
            {schema && (
              <span className="text-xs text-neutral-500">
                {schema.table_count} table{schema.table_count === 1 ? "" : "s"} · {schema.relationship_count} relationship{schema.relationship_count === 1 ? "" : "s"} · {schema.source}
              </span>
            )}
          </div>
          {schemaError && (
            <p role="alert" className="mt-3 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
              {schemaError}
            </p>
          )}

          {schema && (
            <>
              <div className="mt-5 flex flex-col gap-2 border-t border-white/[0.08] pt-4 sm:flex-row">
                <input
                  value={tableQuery}
                  onChange={(event) => setTableQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void findTables();
                  }}
                  placeholder="Where is the users table?"
                  className="h-10 min-w-0 flex-1 rounded-md border border-white/[0.12] bg-black px-3 text-sm text-white outline-none placeholder:text-neutral-600 focus:border-white/40"
                />
                <button
                  type="button"
                  onClick={() => void findTables()}
                  disabled={!tableQuery.trim()}
                  className="inline-flex h-10 items-center justify-center rounded-md border border-white/[0.12] px-4 text-sm text-white hover:bg-white/[0.05] disabled:opacity-50"
                >
                  Find tables
                </button>
              </div>

              {tableMatches && (
                <div className="mt-4">
                  <h3 className="text-sm font-medium text-white">Table matches</h3>
                  {tableMatches.length === 0 ? (
                    <p className="mt-2 text-sm text-neutral-500">No table matched that query.</p>
                  ) : (
                    <ul className="mt-3 space-y-3">
                      {tableMatches.map((match) => (
                        <li key={`${match.schema}.${match.table}`} className="rounded-md border border-white/[0.08] p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <code className="text-sm text-white">{match.schema}.{match.table}</code>
                            <span className="text-xs text-neutral-500">{match.confidence} confidence</span>
                          </div>
                          <p className="mt-1 text-xs text-neutral-500">
                            {match.columns.length} columns
                            {match.matched_columns.length > 0 ? ` · matches: ${match.matched_columns.join(", ")}` : ""}
                          </p>
                          {match.relationships.length > 0 && (
                            <p className="mt-1 text-xs text-neutral-500">
                              Relations: {match.relationships.map((rel) => `${rel.from_table}.${rel.from_column} → ${rel.to_table}.${rel.to_column}`).join("; ")}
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
                    <thead className="text-neutral-500">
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
                          <td className="py-2 pr-4 font-mono text-neutral-200">{table.schema}.{table.name}</td>
                          <td className="py-2 pr-4 text-neutral-400">{table.columns.map((column) => column.name).join(", ")}</td>
                          <td className="py-2 pr-4 text-neutral-400">{table.primary_key.join(", ") || "—"}</td>
                          <td className="py-2 text-neutral-400">
                            {(table.foreign_keys ?? []).map((fk) => `${fk.column} → ${fk.references_table}.${fk.references_column}`).join("; ") || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>

        {schemaScans.length > 0 && (
          <section className="mt-6 rounded-xl border border-white/[0.12] bg-[#050505] p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">Schema history</p>
            <ul className="mt-3 divide-y divide-white/[0.08]">
              {schemaScans.slice(0, 6).map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <span className="text-neutral-300">{item.owner}/{item.repo}</span>
                  <span className="text-xs text-neutral-500">
                    {item.table_count} table{item.table_count === 1 ? "" : "s"} · {item.relationship_count} relationship{item.relationship_count === 1 ? "" : "s"} · {formatDate(item.started_at)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="mt-8 border-t border-white/[0.08] pt-4 text-xs text-neutral-600">
          Findings are stored per user. This dashboard uses live API responses only; an empty
          workspace stays empty until you connect GitHub or scan SQL.
        </p>
      </main>
    </div>
  );
}
