import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api } from "@/lib/api";

type Provider = {
  id: string;
  label: string;
  requires_key: boolean;
  server_configured: boolean;
  selected: boolean;
  available?: boolean;
  unavailable_reason?: string;
};

type ProviderList = {
  providers: Provider[];
  hosted?: boolean;
  local: {
    base_url: string;
    reachable: boolean;
    models: string[];
    available?: boolean;
    reason?: string;
  };
};

type SavedSettings = {
  provider: string;
  model: string;
  base_url: string;
  has_key: boolean;
  updated_at?: string;
} | null;

export function AISettingsCard({ token }: { token: string | undefined }) {
  const [available, setAvailable] = useState<ProviderList | null>(null);
  const [saved, setSaved] = useState<SavedSettings>(null);
  const [provider, setProvider] = useState("local");
  const [model, setModel] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState<"save" | "test" | "remove" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const providers = await api<ProviderList>("/ai/providers", undefined);
      setAvailable(providers);
      setBaseUrl(providers.local.base_url);
      if (token) {
        const response = await api<{ settings: SavedSettings }>("/ai/settings", token);
        setSaved(response.settings);
        if (response.settings) {
          setProvider(response.settings.provider);
          setModel(response.settings.model);
          if (response.settings.base_url) setBaseUrl(response.settings.base_url);
        } else if (providers.local.reachable && providers.local.models.length > 0) {
          setProvider("local");
          setModel(providers.local.models[0]);
        } else if (providers.local.available === false) {
          // A hosted API cannot reach a model on the user's computer. Start on
          // a provider this deployment can actually call.
          setProvider("gemini");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI provider status could not load.");
    }
  }

  useEffect(() => {
    void load();
    // Reload only when the session token changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setBusy("save");
    setError(null);
    setMessage(null);
    try {
      const response = await api<{ settings: SavedSettings }>("/ai/settings", token, {
        method: "PUT",
        body: JSON.stringify({
          provider,
          model: model.trim(),
          base_url: provider === "local" ? baseUrl.trim() : "",
          ...(apiKey.trim() ? { api_key: apiKey.trim() } : {}),
        }),
      });
      setSaved(response.settings);
      setApiKey("");
      setMessage(
        response.settings
          ? `Saved ${response.settings.provider} / ${response.settings.model}.`
          : "AI settings saved."
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The AI setting could not be saved.");
    } finally {
      setBusy(null);
    }
  }

  async function test() {
    if (!token) return;
    setBusy("test");
    setError(null);
    setMessage(null);
    try {
      const result = await api<{ ok: boolean; provider: string; model: string; error?: string }>(
        "/ai/test",
        token,
        {
          method: "POST",
          body: JSON.stringify({
            provider,
            model: model.trim(),
            base_url: provider === "local" ? baseUrl.trim() : "",
            ...(apiKey.trim() ? { api_key: apiKey.trim() } : {}),
          }),
        }
      );
      if (result.ok) {
        setMessage(`${result.provider} / ${result.model} answered.`);
      } else {
        setError(result.error || "The provider did not answer.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "The connection test failed.");
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!token) return;
    setBusy("remove");
    setError(null);
    setMessage(null);
    try {
      await api<void>("/ai/settings", token, { method: "DELETE" });
      setSaved(null);
      setApiKey("");
      setMessage("The saved AI provider was removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The AI setting could not be removed.");
    } finally {
      setBusy(null);
    }
  }

  const local = available?.local;
  const localBlocked = local?.available === false;
  const localHostedReason =
    local?.reason ||
    "Local AI runs only in the Codle desktop app or a self-hosted Codle API. This hosted server cannot reach a model on your computer.";
  const localUsable = !localBlocked;
  const canSubmit =
    busy === null &&
    Boolean(token) &&
    !(provider === "local" && (available === null || !localUsable));
  const modelPlaceholder =
    provider === "local" ? "llama3.2" : provider === "gemini" ? "gemini-flash-lite-latest" : "gpt-4o-mini";

  return (
    <section className="mt-6 rounded-xl border border-white/[0.12] bg-[#050505] p-5">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">AI providers</p>
          <h2 className="mt-1 text-lg font-medium text-white">Bring your own key or use a local model</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-neutral-400">
            Scans, diagnostics and safe repairs work without AI. Add your own key, or a local model
            when you self-host Codle, to get AI findings and explanations. Keys are encrypted on the
            server and never sent back to this page.
          </p>
        </div>
        <span className="rounded border border-white/[0.12] px-2 py-1 text-[10px] uppercase tracking-wider text-neutral-400">
          {saved ? `${saved.provider} / ${saved.model}` : "No saved provider"}
        </span>
      </div>

      <p className="mt-3 text-xs text-neutral-500">
        {!local
          ? "Checking AI providers…"
          : localBlocked
            ? localHostedReason
            : local.reachable
              ? `Local server ready at ${local.base_url} (${local.models.length} model${local.models.length === 1 ? "" : "s"}).`
              : `No local model answered at ${local.base_url}. Start Ollama, then reload.`}
      </p>

      <form onSubmit={(event) => void save(event)} className="mt-4 space-y-3 border-t border-white/[0.08] pt-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-neutral-400">
            Provider
            <select
              value={provider}
              onChange={(event) => setProvider(event.target.value)}
              className="mt-1 h-10 w-full rounded-md border border-white/[0.12] bg-black px-3 text-sm text-white outline-none focus:border-white/40"
            >
              {(available?.providers ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                  {item.available === false
                    ? " (not available on this server)"
                    : item.requires_key && !item.server_configured
                      ? " (key needed)"
                      : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-neutral-400">
            Model
            <input
              value={model}
              onChange={(event) => setModel(event.target.value)}
              list={provider === "local" && local?.reachable ? "codle-local-models" : undefined}
              placeholder={modelPlaceholder}
              className="mt-1 h-10 w-full rounded-md border border-white/[0.12] bg-black px-3 text-sm text-white outline-none placeholder:text-neutral-600 focus:border-white/40"
            />
            {provider === "local" && local?.reachable && (
              <datalist id="codle-local-models">
                {local.models.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            )}
          </label>
        </div>

        {provider === "local" ? (
          localUsable ? (
            <label className="block text-xs text-neutral-400">
              Local server URL
              <input
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                placeholder="http://127.0.0.1:11434/v1"
                className="mt-1 h-10 w-full rounded-md border border-white/[0.12] bg-black px-3 font-mono text-xs text-neutral-200 outline-none placeholder:text-neutral-600 focus:border-white/40"
              />
              <span className="mt-1 block text-[11px] text-neutral-600">
                Loopback only. Start Ollama with <code className="text-neutral-400">ollama serve</code>, then pull a model.
              </span>
            </label>
          ) : (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm leading-relaxed text-amber-200">
              {localHostedReason} Desktop and CLI users can still run Ollama on their own machine.
            </div>
          )
        ) : (
          <label className="block text-xs text-neutral-400">
            API key {saved?.provider === provider && saved.has_key ? "(saved; leave empty to keep)" : ""}
            <input
              type="password"
              autoComplete="off"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder={saved?.provider === provider && saved.has_key ? "••••••••" : "Paste your key"}
              className="mt-1 h-10 w-full rounded-md border border-white/[0.12] bg-black px-3 font-mono text-xs text-neutral-200 outline-none placeholder:text-neutral-600 focus:border-white/40"
            />
          </label>
        )}

        {error && (
          <p role="alert" className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </p>
        )}
        {message && (
          <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">
            {message}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex h-10 items-center justify-center rounded-md bg-white px-4 text-sm font-medium text-black hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy === "save" ? "Saving…" : "Save provider"}
          </button>
          <button
            type="button"
            onClick={() => void test()}
            disabled={!canSubmit}
            className="inline-flex h-10 items-center justify-center rounded-md border border-white/[0.12] px-4 text-sm text-white hover:bg-white/[0.05] disabled:opacity-50"
          >
            {busy === "test" ? "Testing…" : "Test connection"}
          </button>
          {saved && (
            <button
              type="button"
              onClick={() => void remove()}
              disabled={busy !== null}
              className="inline-flex h-10 items-center justify-center rounded-md border border-white/[0.12] px-4 text-sm text-neutral-400 hover:bg-white/[0.05] disabled:opacity-50"
            >
              {busy === "remove" ? "Removing…" : "Remove saved provider"}
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
