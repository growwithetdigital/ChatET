export interface ReaPromptTemplate {
  id: string;
  section: string;
  title: string;
  badge: string;
  summary: string;
  prompt: string;
  deliverable: string;
}

export const REAP_WRITING_RULES: { number: string; title: string; rule: string }[] = [
  {
    number: '01',
    title: 'One Feature Per Prompt',
    rule: 'Target a narrow <FEATURE> or data boundary rather than asking to "reverse engineer everything."',
  },
  {
    number: '02',
    title: 'Demand Concrete Anchors',
    rule: 'Require exact file paths, route URLs, storage keys, symbol names, or SHA-256 evidence IDs.',
  },
  {
    number: '03',
    title: 'Separate Fact, Inference & Unknown',
    rule: 'Keep verified static/runtime Observations strictly separate from Inferences and open unk_* items.',
  },
  {
    number: '04',
    title: 'Static First',
    rule: 'Inspect schemas, source files, bundles, and configs before speculating on live execution paths.',
  },
  {
    number: '05',
    title: 'Require a Deliverable',
    rule: 'End every investigation with a CLONE_SPEC.md, redline matrix, test checklist, or next verification probe.',
  },
  {
    number: '06',
    title: 'State Scope Explicitly',
    rule: 'Define included subsystems, redaction limits, and what remains unexamined in coverage.',
  },
];

// Curated from https://github.com/JoasASantos/REA-Prompts (REAP) & adapted for morluto/rea evidence workflows
export const REAP_CURATED_PROMPTS: ReaPromptTemplate[] = [
  {
    id: 'reap-wildcard-start',
    section: 'Start Here',
    title: 'Wildcard Feature Investigation (REAP Core)',
    badge: 'Wildcard · Static-First',
    summary:
      'Universal static-first reverse-engineering template that locks scope, separates confirmed Observations from Hypotheses, logs limitations, and ends with a behavioral spec.',
    deliverable: 'Behavioral Spec + Verification Tests',
    prompt: `Investigate <FEATURE> in <APPLICATION> using a static-first reverse-engineering workflow:
1. Inventory the exact artifacts, endpoints, storage keys, and entry points inspected.
2. Trace <FEATURE> end-to-end from UI/input trigger -> state transformation -> network/storage sink.
3. Strictly separate Confirmed Observations (with exact file paths, keys, routes, or evidence IDs) from Inferences/Hypotheses.
4. Declare explicit coverage limitations and record any Residual Unknowns (unk_*).
5. Deliver a clean-room behavioral spec and concrete verification probes to resolve open unknowns.`,
  },
  {
    id: 'reap-first-look',
    section: 'Reconnaissance',
    title: 'First Look at an Unfamiliar App Architecture',
    badge: 'Architecture Map',
    summary:
      'Builds an initial structural map of entry points, persistence layers, IPC/API boundaries, and ranks the top 3 high-leverage features to trace next.',
    deliverable: 'Architecture Map + Top 3 Next Probes',
    prompt: `Perform a First-Look architectural triage of <APPLICATION>:
1. Identify the runtime stack, build/entry points, external API routes, and client/server persistence boundaries.
2. Map all data stores (localStorage, IndexedDB, SQLite, cloud sync collections) and auth/security gates.
3. Separate verified file/route Observations from architectural Inferences.
4. Rank the Top 3 highest-value features or risks to investigate next with exact starting files or endpoints.`,
  },
  {
    id: 'reap-trace-feature',
    section: 'Feature Tracing',
    title: 'Explain One Feature (Static Trace)',
    badge: 'End-to-End Trace',
    summary:
      'Isolates a single feature and traces every handler, state mutation, dependency, fallback branch, and side effect without guessing uninspected code.',
    deliverable: 'Step-by-Step Call & Data Flow',
    prompt: `Trace how <FEATURE> works statically inside <APPLICATION>:
1. Pinpoint the exact UI or API entry point and triggering user action.
2. List the functions, hooks, middlewares, and fallback paths in execution order.
3. Show the exact payload shape entering and leaving each boundary (state, storage, network).
4. Label Facts vs. Inferences vs. Residual Unknowns, and flag any silent failure or truncation paths.`,
  },
  {
    id: 'reap-button-to-effect',
    section: 'UI -> Sink',
    title: 'Trace Button / User Action to Storage & Network Effect',
    badge: 'UI -> Persistence',
    summary:
      'Follows a single click or command all the way to localStorage mutations, Express POST bodies, and cloud database writes.',
    deliverable: 'Mutation & Side-Effect Ledger',
    prompt: `Trace the exact execution chain when a user triggers <FEATURE> in <APPLICATION>:
1. Identify the React/UI handler and immediate optimistic state updates.
2. Document every localStorage/IndexedDB write, API request (/api/*), SSE stream event, and Firestore write triggered.
3. Check for validation caps, error swallowers, retry fallbacks, and PII/key redaction.
4. Provide a verification checklist to confirm every side effect at runtime.`,
  },
  {
    id: 'reap-js-electron-bundle',
    section: 'Web & Electron',
    title: 'Web Bundle / Electron App Anatomy & IPC Audit',
    badge: 'JS / Electron / Web',
    summary:
      'Inspects bundled JS/TS modules, IPC/REST bridges, preloads/auth headers, and release exposure surfaces.',
    deliverable: 'Channel & Exposure Audit',
    prompt: `Audit the web/Electron application boundaries in <APPLICATION> (focusing on <FEATURE>):
1. Separate first-party application logic from third-party framework/SDK boilerplate.
2. Inventory all API endpoints, IPC/contextBridge channels, WebSocket/SSE streams, and auth headers.
3. Check for release exposure risks (leaked client keys, unauthenticated endpoints, unsanitized HTML/URLs, schema drift).
4. List strict Observations, Inferences, and prioritized hardening fixes.`,
  },
  {
    id: 'reap-android-apk',
    section: 'Mobile / APK',
    title: 'Android APK & Mobile Client Audit',
    badge: 'APK · Permissions & Storage',
    summary:
      'Audits Android manifest permissions, exported components, SharedPreferences/SQLite/keystore secrets, and separates static strings from live endpoints.',
    deliverable: 'Mobile Attack Surface Report',
    prompt: `Perform a static-first mobile security and data audit on <APPLICATION> (<FEATURE>):
1. Review declared permissions, exported activities/services/receivers, and deep-link schemes.
2. Locate local persistence (SharedPreferences, Room/SQLite, files, Android Keystore) and crypto primitives.
3. Strictly distinguish hardcoded static URLs/strings from runtime-confirmed network traffic.
4. Flag high-severity risks and specify exact dynamic Frida/proxy verification steps.`,
  },
  {
    id: 'reap-clean-room-spec',
    section: 'Specifications',
    title: 'Clean-Room Behavioral Clone Spec (CLONE_SPEC.md)',
    badge: 'Black-Box Spec',
    summary:
      'Produces a concise, implementation-independent behavioral specification covering screens, state machines, wire formats, and error contracts.',
    deliverable: 'CLONE_SPEC.md',
    prompt: `Generate a clean-room CLONE_SPEC.md for <FEATURE> in <APPLICATION>:
1. Document user-visible screens, inputs, state transitions, and persistence contracts without copying proprietary code verbatim.
2. Define exact request/response schemas, storage formats, limits/truncation rules, and error handling behaviors.
3. Mark every unverified edge case explicitly as UNKNOWN rather than inventing behavior.
4. End with acceptance tests that verify specification parity.`,
  },
  {
    id: 'reap-compare-versions',
    section: 'Diff & Evolution',
    title: 'Compare Two Versions (compare_application_versions)',
    badge: 'Version Diff Audit',
    summary:
      'Compares two snapshots, schema revisions, or releases to surface changed routes, storage keys, limits, and regression risks.',
    deliverable: 'Delta & Regression Matrix',
    prompt: `Compare the previous and current versions of <FEATURE> in <APPLICATION>:
1. Inventory added, removed, and modified API routes, storage keys, schema caps, and UI entry points.
2. Identify breaking serialization changes, backward-compatibility gaps for cached localStorage data, and new exposure vectors.
3. Separate confirmed diffs from behavioral hypotheses and list targeted regression tests.`,
  },
  {
    id: 'reap-audit-unknowns',
    section: 'Continuity',
    title: 'Continue Investigation & Audit Residual Unknowns',
    badge: 'unk_* Resolution',
    summary:
      'Picks up a multi-step REA investigation by triaging open unk_* items, ranking blind spots by severity, and designing exact probes to close them.',
    deliverable: 'Prioritized Probe Plan',
    prompt: `Review the current Residual Unknowns ledger (unk_*) for <APPLICATION> (<FEATURE>):
1. Rank open unknowns by severity and blast radius (security exposure, data loss/truncation, silent fallback bugs).
2. Cross-reference which unknowns can be resolved statically vs. which require live runtime capture or Storage/Firestore probes.
3. Design the exact minimum-effort probe (command, UI action, or network inspection) to resolve each top unknown.`,
  },
  {
    id: 'reap-native-binary-triage',
    section: 'Native / Binaries',
    title: 'Native / Go / Rust / Firmware Binary Triage',
    badge: 'ELF / PE / Mach-O',
    summary:
      'Triages compiled executables using header format, imports, embedded strings (pclntab/panic strings), and stripped-symbol heuristics.',
    deliverable: 'Binary Triage Brief',
    prompt: `Triage the compiled binary or native module <FEATURE> in <APPLICATION>:
1. Identify binary format, architecture, compiler toolchain hints (Go pclntab, Rust panic strings, C++ RTTI/vtables), and packing/stripping status.
2. Inventory imported libraries, syscalls, crypto constants, and embedded configuration/URL strings.
3. Identify the highest-signal entry functions or dispatch tables to analyze first.
4. Separate static symbol observations from unconfirmed runtime assumptions.`,
  },
];
