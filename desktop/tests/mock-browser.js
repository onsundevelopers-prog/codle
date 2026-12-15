/* Test-only browser mock for visual checks. Not shipped in the app. */
(() => {
  const now = new Date().toISOString();
  const project = {
    id: "p1",
    name: "acme-dashboard",
    root: "C:\\Users\\Dev\\Projects\\acme-dashboard",
    addedAt: now,
    lastScanAt: now,
    monitor: true,
  };
  const intel = {
    projectId: "p1",
    root: project.root,
    name: "acme-dashboard",
    scannedAt: now,
    fileCount: 214,
    sourceFileCount: 96,
    languages: [
      { name: "TSX", files: 58, percent: 60.4 },
      { name: "TypeScript", files: 22, percent: 22.9 },
      { name: "CSS", files: 10, percent: 10.4 },
      { name: "JSON", files: 4, percent: 4.2 },
      { name: "Markdown", files: 2, percent: 2.1 },
    ],
    frameworks: ["React", "TypeScript", "Vite", "Tailwind CSS"],
    packageManager: "npm",
    scripts: { dev: "vite", build: "tsc -b && vite build", lint: "eslint ." },
    dependencies: ["react", "react-dom", "react-router-dom", "lucide-react", "zustand"],
    devDependencies: ["vite", "typescript", "eslint", "@vitejs/plugin-react"],
    entryPoints: ["src/main.tsx", "src/App.tsx"],
    readmeExcerpt:
      "# Acme Dashboard\n\nA real React dashboard for the Acme operations team.\n\n## Development\n\nnpm install\nnpm run dev",
    imports: [
      { from: "src/App.tsx", to: "src/routes/Dashboard.tsx", external: false },
      { from: "src/App.tsx", to: "src/components/Sidebar.tsx", external: false },
      { from: "src/routes/Dashboard.tsx", to: "src/components/MetricCard.tsx", external: false },
      { from: "src/routes/Dashboard.tsx", to: "src/hooks/useMetrics.ts", external: false },
      { from: "src/App.tsx", to: "react", external: true },
      { from: "src/components/MetricCard.tsx", to: "lucide-react", external: true },
    ],
    unusedDependencies: ["date-fns"],
    sourceFiles: [
      { path: "src/App.tsx", language: "TSX" },
      { path: "src/routes/Dashboard.tsx", language: "TSX" },
      { path: "src/components/Checkout.tsx", language: "TSX" },
      { path: "src/components/Sidebar.tsx", language: "TSX" },
      { path: "src/components/MetricCard.tsx", language: "TSX" },
      { path: "src/hooks/useMetrics.ts", language: "TypeScript" },
      { path: "src/styles/global.css", language: "CSS" },
      { path: "src/main.tsx", language: "TSX" },
    ],
    hasGit: true,
    gitBranch: "main",
    truncated: false,
  };
  const diagnostics = [
    {
      id: "ts:src/components/Checkout.tsx:48:9:17008",
      projectId: "p1",
      file: "src/components/Checkout.tsx",
      line: 48,
      column: 9,
      severity: "critical",
      title: "JSX element has no closing tag",
      message: "JSX element 'section' has no corresponding closing tag.",
      why: "A JSX tag was opened but never closed. JSX requires every non-void element to have a matching closing tag.",
      recommendation:
        "Add the missing closing tag after the element's children. Codle can prepare a conservative fix and verify it with the TypeScript parser.",
      confidence: "confirmed",
      source: "typescript",
      code: "TS17008",
      fixAvailable: true,
      fixDescription: "Close the unclosed section tag",
    },
    {
      id: "rule:src/hooks/useMetrics.ts:22:5:render-effect",
      projectId: "p1",
      file: "src/hooks/useMetrics.ts",
      line: 22,
      column: 5,
      severity: "warning",
      title: "Effect runs after every render",
      message: "The effect has no dependency array, so it runs after every render.",
      why: "Each render starts another fetch. On a busy dashboard this creates a request loop and unnecessary CPU work.",
      recommendation:
        "Add a dependency array with the values the effect uses, or move the fetch outside the component.",
      confidence: "high",
      source: "codle-rule",
      code: "react-effect-deps",
      fixAvailable: true,
      fixDescription: "Add the missing dependency array",
    },
    {
      id: "rule:src/routes/Dashboard.tsx:71:9:a11y-button",
      projectId: "p1",
      file: "src/routes/Dashboard.tsx",
      line: 71,
      column: 9,
      severity: "suggestion",
      title: "Icon-only button has no accessible name",
      message: "A button that only contains an icon needs an aria-label or visible text.",
      why: "Screen-reader users hear 'button' with no purpose, so they cannot know what it does.",
      recommendation: "Add an aria-label that describes the action, such as 'Refresh metrics'.",
      confidence: "high",
      source: "codle-rule",
      code: "a11y-button-name",
      fixAvailable: false,
    },
  ];
  const diff =
    "--- a/src/components/Checkout.tsx\n" +
    "+++ b/src/components/Checkout.tsx\n" +
    "@@ -43,10 +43,11 @@ export function Checkout() {\n" +
    "   return (\n" +
    '     <section className="checkout">\n' +
    "       <CheckoutHeader />\n" +
    "       <PaymentForm onSubmit={submit} />\n" +
    "+      </section>\n" +
    "     </section>\n" +
    "   );\n" +
    " }";
  const change = {
    id: "c1",
    projectId: "p1",
    title: "JSX element has no closing tag",
    summary: "Add the missing closing tag after the element's children.",
    source: "jsx-fix",
    confidence: "confirmed",
    status: "pending",
    createdAt: now,
    appliedAt: null,
    files: [
      {
        path: "src/components/Checkout.tsx",
        created: false,
        beforeHash: "a",
        afterHash: "b",
      },
    ],
    diff,
    verification: "Not applied yet",
    error: null,
  };
  const overview = {
    appVersion: "1.0.0",
    platform: "win32",
    firstRun: false,
    settings: {
      backgroundMonitoring: true,
      launchAtStartup: false,
      autoUpdate: true,
      vscodePath: "C:\\Program Files\\Microsoft VS Code\\Code.exe",
      ai: {
        provider: "local",
        model: "qwen2.5-coder:7b",
        baseUrl: "http://127.0.0.1:11434/v1",
        hasKey: false,
      },
    },
    projects: [project],
    activeProjectId: "p1",
    vscode: {
      found: true,
      path: "C:\\Program Files\\Microsoft VS Code\\Code.exe",
      version: "1.96.0",
      label: "Visual Studio Code",
      error: null,
    },
    vscodeStatus: {
      running: true,
      workspaces: [
        { folder: "C:\\Users\\Dev\\Projects\\acme-dashboard", title: "acme-dashboard" },
        { folder: "C:\\Users\\Dev\\Projects\\api", title: "api" },
      ],
      error: null,
    },
    core: {
      state: "ready",
      error: null,
      logPath: "C:\\Users\\Dev\\AppData\\Roaming\\Codle\\logs\\backend.log",
    },
    ai: {
      provider: "local",
      model: "qwen2.5-coder:7b",
      configured: true,
      localReachable: true,
      localModels: ["qwen2.5-coder:7b", "llama3.2:3b"],
      hasKey: false,
      error: null,
    },
    diagnostics,
    lastAnalysisAt: now,
    notes: [],
    intelligence: intel,
    changes: [change],
  };
  const onboarding = {
    ...overview,
    firstRun: true,
    projects: [],
    activeProjectId: null,
    intelligence: null,
    diagnostics: [],
    changes: [],
    ai: {
      ...overview.ai,
      configured: false,
      localReachable: false,
      localModels: [],
      error: "No local model answered at http://127.0.0.1:11434/v1.",
    },
  };
  const scenario =
    new URLSearchParams(location.search).get("mock") ||
    localStorage.getItem("codle-mock") ||
    "onboarding";
  const data = scenario === "overview" ? overview : onboarding;
  const noop = async () => {};
  const unsub = () => () => {};
  window.codle = {
    bootstrap: async () => data,
    openFullWindow: noop,
    showSidePanel: noop,
    hideSidePanel: noop,
    setSidePanelPinned: noop,
    chooseProject: async () => null,
    addProject: async () => project,
    removeProject: noop,
    setActiveProject: noop,
    scanProject: async () => intel,
    setProjectMonitor: noop,
    openProjectInVSCode: noop,
    runProjectCheck: async () => ({
      script: "lint",
      ok: true,
      output: "No ESLint warnings.",
      durationMs: 842,
    }),
    openDiagnostic: noop,
    prepareFix: async () => change,
    detectVSCode: async () => data.vscode,
    locateVSCode: async () => data.vscode,
    askAssistant: async () => ({
      answer:
        "The checkout section closes twice because a closing tag was inserted in the wrong place. Remove the inner closing tag and keep the one that matches the outer section.",
      provider: "local",
      model: "qwen2.5-coder:7b",
      change,
    }),
    applyChange: async () => change,
    rejectChange: noop,
    rollbackChange: async () => change,
    saveSettings: async () => data.settings,
    setApiKey: async () => data.settings,
    testAI: async () => ({
      ok: true,
      provider: "local",
      model: "qwen2.5-coder:7b",
      error: "",
    }),
    openDataFolder: noop,
    openExternal: noop,
    checkForUpdates: async () => "Automatic updates run in the installed app.",
    onState: unsub,
    onScanProgress: unsub,
    onDiagnostics: unsub,
    onChanges: unsub,
    onToast: unsub,
    onNavigate: unsub,
  };
})();
