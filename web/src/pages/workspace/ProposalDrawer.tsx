import type { FormEvent, ReactNode } from "react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Clock,
  Code2,
  Download,
  TriangleAlert,
  X,
} from "lucide-react";
import {
  PROPOSAL_STATUS_LABELS,
  type Card,
  type Proposal,
  type ProposalPlan,
} from "@/lib/workspaces";
import {
  formatWhen,
  proposalTone,
  type ProposalFormState,
} from "@/pages/workspace/helpers";

const INTENT_LABELS: Record<string, string> = {
  auto: "Auto",
  documentation: "Documentation",
  architecture: "Architecture",
  implementation: "Implementation",
};

type ProposalDrawerProps = {
  open: boolean;
  tab: "new" | "history";
  onTabChange: (tab: "new" | "history") => void;
  onClose: () => void;
  proposals: Proposal[];
  viewProposal: Proposal | null;
  onViewProposal: (id: string | null) => void;
  form: ProposalFormState;
  onFormChange: (updater: (form: ProposalFormState) => ProposalFormState) => void;
  selectedCard: Card | null;
  pendingCards: number;
  pendingLinks: number;
  removedCount: number;
  busy: boolean;
  error: string | null;
  isLocalWorkspace: boolean;
  applying: boolean;
  confirmApply: boolean;
  onConfirmApply: (value: boolean) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onApply: () => void;
  onDownloadPatch: (proposalId: string) => void;
  onViewSource: (path: string) => void;
  saveBusy: boolean;
};

function DiffLines({ diff }: { diff: string }): ReactNode {
  const lines = diff.split("\n");
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return (
    <>
      {lines.map((line, index) => {
        let kind = "";
        if (line.startsWith("+++") || line.startsWith("---")) kind = " is-file";
        else if (line.startsWith("@@")) kind = " is-hunk";
        else if (line.startsWith("+")) kind = " is-add";
        else if (line.startsWith("-")) kind = " is-del";
        return (
          <span key={index} className={`wpc-diff-line${kind}`}>
            {line || " "}
            {"\n"}
          </span>
        );
      })}
    </>
  );
}

export function ProposalDrawer({
  open,
  tab,
  onTabChange,
  onClose,
  proposals,
  viewProposal,
  onViewProposal,
  form,
  onFormChange,
  selectedCard,
  pendingCards,
  pendingLinks,
  removedCount,
  busy,
  error,
  isLocalWorkspace,
  applying,
  confirmApply,
  onConfirmApply,
  onSubmit,
  onApply,
  onDownloadPatch,
  onViewSource,
  saveBusy,
}: ProposalDrawerProps) {
  if (!open) return null;

  const title = viewProposal
    ? "Proposal details"
    : tab === "new"
      ? "New proposal"
      : "Proposal history";

  return (
    <div
      className="wpc-drawer-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="wpc-drawer" role="dialog" aria-modal="true" aria-label="Proposals">
        <header className="wpc-drawer-head">
          <div className="min-w-0">
            <p className="wpc-eyebrow">Propose</p>
            <h2>{title}</h2>
          </div>
          <button type="button" className="wpc-icon-btn" onClick={onClose} aria-label="Close proposals">
            <X size={16} />
          </button>
        </header>
        <div className="wpc-drawer-tabs" role="tablist" aria-label="Proposal views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "new"}
            className={`wpc-drawer-tab${tab === "new" ? " is-active" : ""}`}
            onClick={() => {
              onTabChange("new");
              onViewProposal(null);
            }}
          >
            New proposal
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "history"}
            className={`wpc-drawer-tab${tab === "history" ? " is-active" : ""}`}
            onClick={() => {
              onTabChange("history");
              onViewProposal(null);
            }}
          >
            History <span className="wpc-count">{proposals.length}</span>
          </button>
        </div>
        <div className="wpc-drawer-body">
          {error && (
            <div className="wpc-callout wpc-callout--error" role="alert">
              <p>{error}</p>
            </div>
          )}

          {viewProposal ? (
            <ProposalDetail
              proposal={viewProposal}
              tab={tab}
              isLocalWorkspace={isLocalWorkspace}
              confirmApply={confirmApply}
              onConfirmApply={onConfirmApply}
              applying={applying}
              saveBusy={saveBusy}
              onBack={() => onViewProposal(null)}
              onApply={onApply}
              onDownloadPatch={() => onDownloadPatch(viewProposal.id)}
              onViewSource={onViewSource}
            />
          ) : tab === "new" ? (
            <form className="wpc-form" onSubmit={onSubmit}>
              <p className="wpc-hint">
                A proposal reads your map changes, finds affected files, lists risks and makes a plan.
                Code changes happen only after you review and apply. Moving a card never edits code.
              </p>
              <label className="wpc-field">
                <span>Intent</span>
                <select
                  value={form.intent}
                  onChange={(event) =>
                    onFormChange((current) => ({
                      ...current,
                      intent: event.target.value as ProposalFormState["intent"],
                    }))
                  }
                >
                  <option value="auto">Auto — choose from my change</option>
                  <option value="documentation">Documentation — update docs/ARCHITECTURE.md</option>
                  <option value="architecture">Architecture — record a design decision</option>
                  <option value="implementation">Implementation — change code (needs AI)</option>
                </select>
              </label>
              <fieldset className="wpc-fieldset">
                <legend>Scope</legend>
                <label className="wpc-radio">
                  <input
                    type="radio"
                    name="wpc-scope"
                    checked={form.scope === "changes"}
                    onChange={() => onFormChange((current) => ({ ...current, scope: "changes" }))}
                  />
                  <span>
                    All pending map changes{" "}
                    <span className="wpc-count">
                      {pendingCards} card(s), {pendingLinks} link(s), {removedCount} removal(s)
                    </span>
                  </span>
                </label>
                <label className={`wpc-radio${selectedCard ? "" : " is-disabled"}`}>
                  <input
                    type="radio"
                    name="wpc-scope"
                    checked={form.scope === "selected"}
                    disabled={!selectedCard}
                    onChange={() => onFormChange((current) => ({ ...current, scope: "selected" }))}
                  />
                  <span>
                    {selectedCard ? (
                      <>
                        Only selected card: <strong>{selectedCard.title}</strong>
                      </>
                    ) : (
                      "Only selected card (select a card first)"
                    )}
                  </span>
                </label>
              </fieldset>
              <label className="wpc-field">
                <span>Title (optional)</span>
                <input
                  value={form.title}
                  maxLength={160}
                  placeholder="Short name for this change"
                  onChange={(event) =>
                    onFormChange((current) => ({ ...current, title: event.target.value }))
                  }
                />
              </label>
              <label className="wpc-field">
                <span>Describe the change</span>
                <textarea
                  rows={5}
                  maxLength={4000}
                  value={form.description}
                  placeholder="Example: Document how billing export works for account admins. Or: Add an export endpoint to app/billing.py."
                  onChange={(event) =>
                    onFormChange((current) => ({ ...current, description: event.target.value }))
                  }
                />
              </label>
              <div className="wpc-apply-actions">
                <button type="submit" className="wpc-btn wpc-btn--primary" disabled={busy}>
                  {busy ? "Building proposal…" : "Generate proposal"}
                </button>
                <span className="wpc-hint">
                  {selectedCard && form.scope === "selected"
                    ? "Uses the selected card only."
                    : "You can review every step before anything is applied."}
                </span>
              </div>
            </form>
          ) : proposals.length === 0 ? (
            <p className="wpc-hint">
              No proposals yet. Change the map or write a description, then open New proposal.
            </p>
          ) : (
            <ul className="wpc-history">
              {proposals.map((proposal) => (
                <li key={proposal.id}>
                  <button
                    type="button"
                    className="wpc-history-row"
                    onClick={() => onViewProposal(proposal.id)}
                  >
                    <div className="wpc-history-top">
                      <span className={`wpc-status wpc-status--${proposalTone(proposal.status)}`}>
                        {PROPOSAL_STATUS_LABELS[proposal.status] ?? proposal.status}
                      </span>
                      <span className="wpc-when">
                        <Clock size={12} /> {formatWhen(proposal.created_at)}
                      </span>
                    </div>
                    <p className="wpc-history-title">{proposal.title}</p>
                    <p className="wpc-history-sum">{proposal.summary}</p>
                    <span className="wpc-history-go">
                      Open <ChevronRight size={12} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}

function ProposalDetail({
  proposal,
  tab,
  isLocalWorkspace,
  confirmApply,
  onConfirmApply,
  applying,
  saveBusy,
  onBack,
  onApply,
  onDownloadPatch,
  onViewSource,
}: {
  proposal: Proposal;
  tab: "new" | "history";
  isLocalWorkspace: boolean;
  confirmApply: boolean;
  onConfirmApply: (value: boolean) => void;
  applying: boolean;
  saveBusy: boolean;
  onBack: () => void;
  onApply: () => void;
  onDownloadPatch: () => void;
  onViewSource: (path: string) => void;
}) {
  const plan = (proposal.plan ?? {}) as ProposalPlan;
  const affected = plan.affected_files ?? [];
  const steps = plan.steps ?? [];
  const risks = plan.risks ?? [];
  const changedCards = plan.changed_cards ?? [];
  const removedList = plan.removed ?? [];
  const changes = proposal.changes ?? [];
  const canPatch = proposal.status === "ready" && changes.length > 0;

  return (
    <div className="wpc-prop">
      <button type="button" className="wpc-back" onClick={onBack}>
        <ArrowLeft size={13} /> {tab === "history" ? "Back to history" : "Back to form"}
      </button>
      <h3 className="wpc-prop-title">{proposal.title}</h3>
      <div className="wpc-prop-head">
        <span className={`wpc-status wpc-status--${proposalTone(proposal.status)}`}>
          {PROPOSAL_STATUS_LABELS[proposal.status] ?? proposal.status}
        </span>
        <span className="wpc-badge wpc-badge--ghost">
          {INTENT_LABELS[proposal.intent] ?? proposal.intent}
        </span>
        <span className="wpc-when">
          <Clock size={12} /> {formatWhen(proposal.created_at)}
        </span>
      </div>
      <p className="wpc-prop-summary">{proposal.summary}</p>

      {(changedCards.length > 0 || removedList.length > 0) && (
        <section className="wpc-section">
          <h4>Map changes</h4>
          <div className="wpc-tags">
            {changedCards.map((card) => (
              <span key={card.id} className="wpc-tag">
                {card.title}
              </span>
            ))}
            {removedList.map((item, index) => (
              <span key={`${item.source_key}-${index}`} className="wpc-tag wpc-tag--warn">
                Remove: {item.title || item.source_key}
              </span>
            ))}
          </div>
        </section>
      )}

      <section className="wpc-section">
        <h4>
          Impact <span className="wpc-count">{affected.length}</span>
        </h4>
        {affected.length === 0 ? (
          <p className="wpc-hint">
            No files matched this change. Name a module or file in the description to trace impact.
          </p>
        ) : (
          <ul className="wpc-affected">
            {affected.map((item) => (
              <li key={item.path}>
                <div className="wpc-affected-row">
                  <span className={`wpc-pill ${item.direct ? "wpc-pill--direct" : "wpc-pill--dep"}`}>
                    {item.direct ? "Direct" : "Imports it"}
                  </span>
                  <code className="wpc-path">{item.path}</code>
                  <button
                    type="button"
                    className="wpc-mini"
                    onClick={() => onViewSource(item.path)}
                    title="View this file"
                  >
                    <Code2 size={12} /> View
                  </button>
                </div>
                <p className="wpc-affected-reason">{item.reason}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {risks.length > 0 && (
        <section className="wpc-section">
          <h4>
            Risks to check <span className="wpc-count">{risks.length}</span>
          </h4>
          <ul className="wpc-risks">
            {risks.map((risk, index) => (
              <li key={index}>
                <TriangleAlert size={13} />
                <span>{risk}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {steps.length > 0 && (
        <section className="wpc-section">
          <h4>Plan</h4>
          <ol className="wpc-steps">
            {steps.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
        </section>
      )}

      <section className="wpc-section">
        <h4>
          File changes <span className="wpc-count">{changes.length}</span>
        </h4>
        {changes.length === 0 ? (
          <p className="wpc-hint">
            {proposal.status === "needs_ai"
              ? "No code changes were generated. Connect an AI provider to get implementation diffs."
              : "This proposal has no file changes."}
          </p>
        ) : (
          changes.map((change) => (
            <details key={change.path} className="wpc-diff" open>
              <summary>
                <span className="wpc-diff-kind">{change.kind === "create" ? "New file" : "Edit"}</span>
                <code>{change.path}</code>
                <span className="wpc-diff-meta">
                  {change.verifiable ? "Syntax checked" : "Not syntax checked"}
                </span>
              </summary>
              {change.summary && <p className="wpc-hint">{change.summary}</p>}
              <pre className="wpc-diff-body">
                <DiffLines diff={change.diff ?? ""} />
              </pre>
            </details>
          ))
        )}
      </section>

      <section className="wpc-section wpc-apply-box">
        <h4>Apply</h4>
        {proposal.status === "applied" ? (
          <p className="wpc-applied">
            <Check size={14} /> Applied and checked
            {proposal.applied_at ? ` ${formatWhen(proposal.applied_at)}` : ""}. The map updated from
            the codebase.
          </p>
        ) : proposal.status === "needs_ai" ? (
          <div className="wpc-callout wpc-callout--info">
            <p className="wpc-callout-title">
              <TriangleAlert size={14} /> Needs an AI provider
            </p>
            <p className="wpc-hint">
              Codle did not fake any code changes. Add a Gemini or OpenAI key, or a local model, in AI
              settings, then generate the proposal again.
            </p>
            <a className="wpc-btn wpc-btn--sm" href="/dashboard#ai-settings">
              Open AI settings
            </a>
          </div>
        ) : proposal.status === "ready" ? (
          isLocalWorkspace ? (
            <>
              <label className="wpc-check">
                <input
                  type="checkbox"
                  checked={confirmApply}
                  onChange={(event) => onConfirmApply(event.target.checked)}
                />
                <span>
                  I confirm Codle may write {changes.length} file{changes.length === 1 ? "" : "s"} in
                  this local folder. Codle backs up each file, checks syntax and rolls back on failure.
                </span>
              </label>
              <div className="wpc-apply-actions">
                <button
                  type="button"
                  className="wpc-btn wpc-btn--primary"
                  disabled={!confirmApply || applying || saveBusy}
                  onClick={onApply}
                >
                  {applying ? "Applying…" : "Apply locally"}
                </button>
                {canPatch && (
                  <button type="button" className="wpc-btn" onClick={onDownloadPatch}>
                    <Download size={13} /> Download patch
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="wpc-hint">
                This is a GitHub map. Local apply works only for local folders in Codle Desktop.
                Download the patch and apply it in your repository.
              </p>
              {canPatch && (
                <button type="button" className="wpc-btn wpc-btn--primary" onClick={onDownloadPatch}>
                  <Download size={13} /> Download patch
                </button>
              )}
            </>
          )
        ) : proposal.status === "verification_failed" ? (
          <p className="wpc-hint">
            The last apply failed verification. No file was kept changed. Fix the cause, then
            generate a new proposal.
          </p>
        ) : (
          <p className="wpc-hint">This proposal is a plan only. Nothing is applied automatically.</p>
        )}
      </section>
    </div>
  );
}
