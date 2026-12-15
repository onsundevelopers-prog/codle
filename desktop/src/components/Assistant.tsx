import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Bot,
  Cloud,
  FileCode2,
  HardDrive,
  Send,
  ShieldCheck,
  Sparkles,
  User,
  Wand2,
} from "lucide-react";

import type {
  AppPage,
  AssistantAnswer,
  AssistantAskRequest,
  Bootstrap,
} from "../../shared/types";
import { fileName, providerLabel, sourceLabel } from "../format";
import { Button, Card, EmptyState, Notice } from "../ui";
import { PageHead } from "./Shell";

type Message =
  | { role: "user"; text: string }
  | {
      role: "assistant";
      text: string;
      provider: string;
      model: string;
      changeId?: string | null;
    }
  | { role: "error"; text: string };

const TASKS: Array<{ value: AssistantAskRequest["task"]; label: string }> = [
  { value: "explain", label: "Explain" },
  { value: "fix", label: "Fix a problem" },
  { value: "refactor", label: "Refactor" },
  { value: "generate", label: "Generate code" },
  { value: "architecture", label: "Architecture" },
];

const SUGGESTIONS: Record<AssistantAskRequest["task"], string[]> = {
  explain: [
    "Explain what this file does and where it is risky.",
    "Walk me through the data flow in this component.",
  ],
  fix: [
    "Fix the current diagnostics with the smallest safe change.",
    "Explain why this code is broken, then propose a correction.",
  ],
  refactor: [
    "Refactor this file without changing its behavior.",
    "Reduce duplication here and keep the public API stable.",
  ],
  generate: [
    "Add a typed loading state and an error state to this component.",
    "Add an accessible empty state for this list.",
  ],
  architecture: [
    "Explain the architecture around this file and the likely boundaries.",
    "What should I change first to reduce coupling in this project?",
  ],
};

export function Assistant({
  bootstrap,
  busy,
  onAsk,
  onNavigate,
}: {
  bootstrap: Bootstrap;
  busy: string | null;
  onAsk: (request: AssistantAskRequest) => Promise<AssistantAnswer | null>;
  onNavigate: (page: AppPage) => void;
}) {
  const project = bootstrap.projects.find((item) => item.id === bootstrap.activeProjectId);
  const intelligence = bootstrap.intelligence;
  const files = useMemo(() => intelligence?.sourceFiles ?? [], [intelligence]);
  const firstDiagnosticFile = bootstrap.diagnostics[0]?.file;
  const [filePath, setFilePath] = useState(
    firstDiagnosticFile || files[0]?.path || "",
  );
  const [task, setTask] = useState<AssistantAskRequest["task"]>("explain");
  const [instruction, setInstruction] = useState("");
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [messages, setMessages] = useState<Message[]>([]);
  const sending = busy === "assistant";

  useEffect(() => {
    if (filePath && files.some((file) => file.path === filePath)) return;
    setFilePath(firstDiagnosticFile || files[0]?.path || "");
  }, [filePath, files, firstDiagnosticFile]);

  if (!project) {
    return (
      <div className="page">
        <PageHead eyebrow="Local model or your own key" title="AI Assistant" />
        <EmptyState
          icon={<Sparkles size={24} />}
          title="Connect a project first"
          detail="The assistant works on files in an authorized project. Add a folder, then choose a file."
        />
      </div>
    );
  }
  if (!intelligence) {
    return (
      <div className="page">
        <PageHead eyebrow="Local model or your own key" title="AI Assistant" detail={project.name} />
        <EmptyState
          icon={<FileCode2 size={24} />}
          title="Scan the project first"
          detail="Codle needs the file list and project summary before it can build a useful prompt."
          action={
            <Button variant="primary" onClick={() => onNavigate("projects")}>
              Go to Projects
            </Button>
          }
        />
      </div>
    );
  }

  const selected = files.find((file) => file.path === filePath);
  const fileDiagnostics = bootstrap.diagnostics.filter((item) => item.file === filePath);
  const provider = bootstrap.ai.provider;

  async function send() {
    if (!filePath || !instruction.trim() || sending || !bootstrap.ai.configured) return;
    const prompt = instruction.trim();
    setMessages((current) => [...current, { role: "user", text: prompt }]);
    setInstruction("");
    const answer = await onAsk({
      projectId: project!.id,
      task,
      filePath,
      instruction: prompt,
      includeDiagnostics,
    });
    if (answer) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          text: answer.answer,
          provider: answer.provider,
          model: answer.model,
          changeId: answer.change?.id ?? null,
        },
      ]);
    } else {
      setMessages((current) => [
        ...current,
        {
          role: "error",
          text: "The assistant did not answer. Check the provider status in Settings.",
        },
      ]);
    }
  }

  return (
    <div className="page assistant-page">
      <PageHead
        eyebrow="Reads only the file you choose"
        title="AI Assistant"
        detail={`${project.name} · ${providerLabel(provider)}${bootstrap.ai.model ? ` · ${bootstrap.ai.model}` : ""}`}
        actions={
          <span className={`provider-pill ${bootstrap.ai.configured ? "is-ready" : ""}`}>
            {provider === "local" ? <HardDrive size={13} /> : <Cloud size={13} />}
            {bootstrap.ai.configured ? "Ready" : "Not configured"}
          </span>
        }
      />

      {!bootstrap.ai.configured ? (
        <Card className="assistant-setup">
          <div className="assistant-setup-icon">
            <Sparkles size={24} />
          </div>
          <div>
            <h2>Connect a model before asking</h2>
            <p>
              Codle has no hidden model. Choose a local OpenAI-compatible server or add
              your own Gemini or OpenAI key. Nothing is sent until you press Send.
            </p>
            {bootstrap.ai.error && <Notice tone="warn">{bootstrap.ai.error}</Notice>}
            <div className="button-row">
              <Button variant="primary" onClick={() => onNavigate("settings")}>
                Open AI settings <ArrowRight size={14} />
              </Button>
              {bootstrap.ai.localModels.length > 0 && (
                <span className="muted">
                  Local models found: {bootstrap.ai.localModels.slice(0, 3).join(", ")}
                </span>
              )}
            </div>
          </div>
        </Card>
      ) : (
        <div className="assistant-layout">
          <section className="chat-panel">
            <div className="chat-scroll">
              {messages.length === 0 ? (
                <div className="chat-empty">
                  <div className="chat-empty-mark">
                    <Bot size={22} />
                  </div>
                  <h2>Ask about your real code</h2>
                  <p>
                    Codle sends the selected file, the project summary, and the diagnostics
                    you choose. It never uploads the whole project.
                  </p>
                  <div className="prompt-grid">
                    {SUGGESTIONS[task].map((prompt) => (
                      <button key={prompt} onClick={() => setInstruction(prompt)}>
                        <Wand2 size={14} />
                        <span>{prompt}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="messages">
                  {messages.map((message, index) =>
                    message.role === "user" ? (
                      <div key={index} className="message message--user">
                        <div className="message-avatar">
                          <User size={14} />
                        </div>
                        <div className="message-body">
                          <p className="message-role">You</p>
                          <p>{message.text}</p>
                        </div>
                      </div>
                    ) : message.role === "error" ? (
                      <div key={index} className="message message--error">
                        <div className="message-avatar">!</div>
                        <div className="message-body">
                          <p className="message-role">Assistant unavailable</p>
                          <p>{message.text}</p>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => onNavigate("settings")}
                          >
                            Check AI settings
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div key={index} className="message message--assistant">
                        <div className="message-avatar message-avatar--bot">
                          <Bot size={14} />
                        </div>
                        <div className="message-body">
                          <p className="message-role">
                            Codle · {providerLabel(message.provider)} · {message.model}
                          </p>
                          <p className="assistant-text">{message.text}</p>
                          {message.changeId ? (
                            <button
                              className="proposed-change"
                              onClick={() => onNavigate("changes")}
                            >
                              <span className="proposed-icon">
                                <Wand2 size={15} />
                              </span>
                              <span>
                                <strong>Proposed file change is ready</strong>
                                <small>
                                  Review the diff, then approve or reject it. Nothing was
                                  written yet.
                                </small>
                              </span>
                              <ArrowRight size={14} />
                            </button>
                          ) : (
                            <p className="no-change">No file changes were proposed.</p>
                          )}
                        </div>
                      </div>
                    ),
                  )}
                  {sending && (
                    <div className="message message--assistant">
                      <div className="message-avatar message-avatar--bot">
                        <Bot size={14} />
                      </div>
                      <div className="message-body">
                        <p className="message-role">Codle is thinking</p>
                        <div className="thinking">
                          <span />
                          <span />
                          <span />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="composer">
              <div className="composer-toolbar">
                <div className="task-tabs">
                  {TASKS.map((item) => (
                    <button
                      key={item.value}
                      className={task === item.value ? "is-active" : ""}
                      onClick={() => setTask(item.value)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <label className="diagnostics-toggle">
                  <input
                    type="checkbox"
                    checked={includeDiagnostics}
                    onChange={(event) => setIncludeDiagnostics(event.target.checked)}
                  />
                  Include diagnostics
                </label>
              </div>
              <textarea
                className="composer-input"
                value={instruction}
                onChange={(event) => setInstruction(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault();
                    void send();
                  }
                }}
                placeholder={`Ask Codle to ${TASKS.find((item) => item.value === task)?.label.toLowerCase()}…`}
                rows={3}
              />
              <div className="composer-footer">
                <span className="composer-file">
                  <FileCode2 size={13} />
                  {selected ? `${selected.path} · ${selected.language}` : "Choose a file"}
                </span>
                <div className="composer-send">
                  <span className="shortcut">Ctrl + Enter</span>
                  <Button
                    variant="primary"
                    icon={<Send size={14} />}
                    onClick={() => void send()}
                    loading={sending}
                    disabled={!filePath || !instruction.trim() || !bootstrap.ai.configured}
                  >
                    Send
                  </Button>
                </div>
              </div>
            </div>
          </section>

          <aside className="context-panel">
            <Card title="Context" eyebrow="What Codle will send">
              <label className="field">
                <span>Focus file</span>
                <select value={filePath} onChange={(event) => setFilePath(event.target.value)}>
                  {files.map((file) => (
                    <option key={file.path} value={file.path}>
                      {file.path}
                    </option>
                  ))}
                </select>
              </label>
              <div className="context-file">
                <FileCode2 size={15} />
                <div>
                  <strong>{selected ? fileName(selected.path) : "No file"}</strong>
                  <p>{selected?.path}</p>
                </div>
              </div>
              <div className="context-stats">
                <div>
                  <strong>{fileDiagnostics.length}</strong>
                  <span>diagnostics in file</span>
                </div>
                <div>
                  <strong>{intelligence.sourceFileCount}</strong>
                  <span>indexed files</span>
                </div>
              </div>
              {fileDiagnostics.length > 0 && (
                <div className="context-diagnostics">
                  {fileDiagnostics.slice(0, 4).map((item) => (
                    <div key={item.id}>
                      <span className={`dot dot--${item.severity}`} />
                      <span>{item.title}</span>
                      <small>line {item.line}</small>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Privacy" eyebrow="Before you send">
              <div className="privacy-row">
                <ShieldCheck size={15} />
                <p>
                  Only <b>{filePath || "the selected file"}</b>, the project summary, and{" "}
                  {includeDiagnostics ? "the diagnostics for this file" : "no diagnostics"} are
                  sent to <b>{providerLabel(provider)}</b>.
                </p>
              </div>
              <div className="privacy-row">
                <HardDrive size={15} />
                <p>
                  Scanning, parsing and rule checks run on this computer. API keys are stored
                  with your system secure storage and never reach this window after saving.
                </p>
              </div>
              <Notice tone="warn">
                AI output can be wrong. Every proposed edit shows a diff and needs your
                approval before Codle writes a file.
              </Notice>
            </Card>

            <Card title="Sources in this file" eyebrow="Real diagnostics only">
              {fileDiagnostics.length === 0 ? (
                <p className="muted">No diagnostics for the selected file.</p>
              ) : (
                <div className="source-summary">
                  {[...new Set(fileDiagnostics.map((item) => item.source))].map((item) => (
                    <span key={item} className="chip">
                      {sourceLabel(item)}
                    </span>
                  ))}
                </div>
              )}
            </Card>
          </aside>
        </div>
      )}
    </div>
  );
}
