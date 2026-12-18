# T3 Code — Custom Frontend Fork

This fork (`thelaggingway/t3code`, branch `custom-frontend`) adds an optional, **frontend-only** power-user UI layer on top of upstream [`pingdotgg/t3code`](https://github.com/pingdotgg/t3code).

- **Frontend-only guarantee**: No changes to `apps/desktop`, `apps/server`, or `packages/*`. Upstream files touched are kept minimal (`apps/web/src/components/AppSidebarLayout.tsx` + new files under `apps/web/src/custom/` + `.github/workflows/custom-frontend.yml`).
- **Auto-rebased nightly**: GitHub Actions automatically rebases `custom-frontend` onto the latest upstream `v*-nightly.*` tag every 6 hours, runs typecheck + static build (`T3CODE_WEB_SOURCEMAP=0`), and publishes verified tarballs to the [`custom-frontend-latest`](https://github.com/thelaggingway/t3code/releases/tag/custom-frontend-latest) release.
- **1-click rollback**: At any time, use **View → Restore Bundled Frontend** in T3 Code Desktop (or switch the sidebar to **Stock** mode) to return immediately to stock T3 Code.

See [`CUSTOM_FRONTEND_CHANGELOG.md`](./CUSTOM_FRONTEND_CHANGELOG.md) for the full release history.

---

## Visual Tour

### Fleet Canvas (`Alt+C`) & Subscriptions Island
Infinite pan/zoom workspace across machines, projects, and color-coded districts with `w/ context` links, off-canvas shelf, District Atlas minimap, and a first-class live **Subscriptions** quota island.

![Fleet Canvas with Subscriptions Island](./docs/custom-frontend/fleet-canvas.png)

### Multi-Provider Agent Swarm (`Alt+S`)
Delegate-only Orchestrator paired with a 4-tab Companion Deck (**Pool & Slots**, **Workers**, **Board**, **Graph**), cross-machine worktree lanes, live quota auto-scaling, and a pinned **`@verifier`** lane.

![Multi-Provider Agent Swarm View](./docs/custom-frontend/agent-swarm.png)

### Advisory Council (`Alt+K`)
Multi-model deliberation room backed by real T3 threads — independent opening takes with sub-agent research, autonomous cross-critique rounds, and an evidence-backed **Chairman** verdict.

![Advisory Council View](./docs/custom-frontend/advisory-council.png)

### Agent Feed (`Alt+F`)
Swipeable card deck with saved lenses, stories-style progress bar, inline **Needs you** command approvals, expandable thread summaries, and quick reply/settle/archive actions.

![Agent Feed View](./docs/custom-frontend/agent-feed.png)

### Unified Redesigned Model Picker
Single zero-upstream model picker shared across Composer, Council, and Swarm — horizontal provider strip, cross-provider search, Favorites/Recent sections, 1-click hover effort pills, heat-gradient **Reasoning Effort** slider, **Fast** / **Ultracode** pills, and a color-toned **Permissions** slider.

![Unified Redesigned Model Picker](./docs/custom-frontend/model-picker.png)

---

## What's Included

### Sidebar & Organization (`CustomSidebarShell`)
- **4 Sidebar Modes**: **Groups** (custom cross-environment folders), **Projects**, **Envs** (machines/servers), and **Stock** (1-click fallback to native T3 Code sidebar).
- **Color-Coded Reorderable Groups**: Tinted group headers with left accent borders, persisted drag-and-drop & Up/Down group reordering, and per-group scratchpad notes.
- **High-Contrast Labels**: Saturated, dark-and-light-mode legible label badges.
- **Parent/Child Thread Nesting**: Automatically nests local delegated/subagent threads (`lineage.parentThreadId`), cross-environment delegated threads (`delegatedFrom`), and forks (`forkedFrom`) under their parent — inheriting parent group and labels by default.
- **Environment Strip**: Pins your local primary machine first, shows live connection & working counts, and supports horizontal mouse-wheel scrolling.

### Multi-Select Filters & Saved Lenses
- **Multi-select everywhere**: Combine multiple **Environments**, **Projects**, **Groups**, **Labels**, and **Statuses** (`Working`, `Idle`, `Settled`, `Archived`) simultaneously.
- **Flexible Time Filter**: Toggle **`Last`** vs **`Older than`** with quick presets (`Any`, `1h`, `6h`, `24h`, `7d`) plus an inline **`hrs…`** custom duration box (accepts bare hours like `3`, `72`, or units like `30m`, `3d`). Matches against real user/agent activity timestamps (`latestUserMessageAt`, run timestamps, visible messages, and pending agent requests) rather than raw `updatedAt`, so auto-settle, settle, archive, snooze, or pin sweeps never resurface old threads.
- **Saved Lenses**: Save any filter combination as a 1-click preset chip (with instant `×` delete).

### Multi-Select & Bulk Cleanup Sweeps
- **Select Mode**: Click the checkbox icon in the sidebar header (`Esc` to exit) to select multiple threads and bulk **Move to group**, **Add label**, **Pin/Unpin**, **Settle**, or **Archive**.
- **Filter Sweeps (`Settle N` / `Archive N`)**: Available in the Sidebar filter bar — opens a confirmation checklist modal (runs in batches of 5) and unconditionally protects **pinned**, **working**, **needs-approval**, and **parents of working children** threads.

### Deliberate Tab Bar, Home, Agent Feed, Spaces, Group Context & Zen Mode
- **Home Surface (`Alt+H`)**: High-signal landing view with a configurable window (default `24h`), inline **Needs you** cards (live Approve/Decline and Question option chips via T3 session commands), **Moving now**, **Ready for review** (with 1-click `✓ Settle` / `Archive`), **Active Spaces**, and a bottom **Stale-idle sweep** strip.
- **Agent Feed (`Alt+F`)**: Mobile-first & desktop swipeable card feed (**horizontal `←`/`→` swipe** for cards, free vertical scroll inside each card, **`Show more`** full-thread expansion, real provider icons on **`Open ↗`**, top-right **`⋮`** thread actions menu, **`+ New`** button, collapsible full multi-select filters + **custom saved Feed lenses**, and inline reply bar).
- **Fleet Canvas (`Alt+C`)**: Infinite pan/zoom workspace canvas with full [`Lxvi101/t3-grid`](https://github.com/Lxvi101/t3-grid) parity plus unified spatial workflows — **Dynamic `Arrange ▾`** (**Group by** `Groups`, `Projects`, `Machines`, `Status`, `Labels`, `Flat` × **Arrangement** `Auto Tree+Grid`, `Kanban Columns`, `Compact Grid`, `Hub & Spoke Radial`, `Timeline` × **Sort** `Recent`, `Priority`, `A–Z` × **Map spread** `Compact` vs `Islands`), **GTA-style Dynamic Districts / Islands** (frames auto-expand in every direction as threads, Ghostty PTY terminals, dev-server web previews, rich notes, and pinned panels grow inside them; drag frame headers to move entire districts, drag bottom-right corner handles to resize workspace, double-click headers to zoom to a district, with automatic collision-free repulsion so neighbors never overlap), **Interactive Bottom-Right District Atlas Minimap (`m`)** (live radar showing districts, labels, threads, terminals, previews, pinned panels, notes, pinned quotas tile, and draggable viewport box + 1-click **`Compact | Islands`** switch, **`Fit`**, and a collapsible clickable district quick-jump list), **Figma-style Snap-to-Alignment guides** (collision-free frame-relative pinning + panel snapping, `Alt` bypass), **Real Interactive Ghostty PTY Terminals** (`Terminal → Machine → Project/Root` on empty canvas & **`Terminal here`** tethered to any thread card in its `cwd`/worktree), **Tethered Per-Thread Floating & Pinnable Panels** (surfaced from card hover bar, right-click, and `+` spoke menu: **Session Output**, **Git Changes**, **Per-Thread Web Preview** w/ remembered URLs, **Rich Notes** w/ interactive checklists & pasted/dropped screenshots, and live **Browser Tab / Device Viewers**), **Quick View** inline native thread & draft composer, **`+ New thread` (`n`)**, **`+` spoke branching** (optional `<t3_context>` carry-over), synced **conceptual links** (`c`), **full sidebar filter & right-click parity** (including custom `hrs…` time & `Sync sidebar`), **marquee multi-select** (`s` / `Shift+drag`), **cross-frame drag-and-drop**, **presentation-style Group Assembly** (`Ctrl+G`, 10 colors, 16 icons), **per-card `Context %` badges** & **resizable cards**, **drag-from-shelf onto canvas**, live **Machine headroom** + opt-in **`Monitor GPU`** & upgraded **`Usage` + First-Class `Subscriptions` Canvas Island** (live bottleneck `%` badge on toolbar button, compact `Limits` ledger, and a visible-by-default draggable/resizable **`Subscriptions`** district/island selectable just like any group across the District Atlas, mobile Island Pager, and `List` view — toggleable via `Usage`), **inline 1-click approvals**, **native 2-finger touchpad 2D pan + pinch-to-zoom** (plus `Space+drag` pan), **`Tidy layout` (`Shift+F`)**, full keyboard navigation (`←↑↓→`/`hjkl` spatial jump, `Tab` linked neighbors, `g` jump hints), and **Mobile-Responsive Fleet Canvas (`CanvasMobileUI.tsx`)** (true 2-finger touch pinch-to-zoom + 2-finger pan, touch-safe 1-finger pan without accidental card ripping, long-press & `⋯` bottom-sheet action menus, compact 2-row mobile header clear of T3's sidebar toggle, 1-tap **`Map | List`** District Outline companion view, adaptive 1/2/3-column mobile islands with priority auto-focus, swipeable bottom Island Pager (`‹ District N/M ›`) + horizontal flick hopping, 3-tier semantic zoom with high-contrast cluster cards and translucent bird's-eye district banners, 1-tap **`Fold N quiet`** / **`+N quiet`** per-island thread folding, full-bleed `100dvh` Quick View with always-accessible `← Canvas` & `×` close controls, and a floating `← Canvas` return pill when opening threads full-screen from Canvas).
- **Unified Redesigned Model Picker (`CustomModelPicker.tsx`, `CustomStepSlider.tsx`, `CustomComposerModelPicker.tsx`, `Alt+M`)**: Zero-upstream-file replacement for the composer model & permissions picker (works across all new threads, existing threads, and Fleet Canvas Quick View via capture-phase trigger interception, with 1-click `Stock` fallback) AND unified across **Advisory Council** (`CouncilLaunchModal.tsx`) and **Agent Swarm** (`SwarmLaunchModal.tsx`) — featuring a horizontal scrollable top provider icon strip (Favorites + all enabled providers), instant cross-provider search, inline hover effort bars on every model row for 1-click model + effort picking, a stacked bottom cool-to-warm `CustomStepSlider` for reasoning effort across all built-in and ACP providers (`reasoningEffort`, `effort`, `thought_level`, `variant`, `thinking`, `reasoning-effort`), a wrapping multi-row footer showing all extra provider controls without clipping (Fast/Speed, Ultracode, Cyber, Mistral/Perch/Amp options, and Capy's **Cloud Machine** `small`–`bigguy`, **Host / Dock**, **Capy Project**, **Captain**, **Delivery**, and **Speed**), multi-model fan-out support on new drafts, and a color-coded Permissions `CustomStepSlider`.
- **Advisory Council View (`Alt+K`)**: Unified group-chat surface (`CustomCouncilView.tsx`, `CouncilLaunchModal.tsx`, `councilEngine.ts`) backed by real top-level T3 threads (1 per seat) with zero hardcoded models — live dynamic provider/model/reasoning-effort pickers, customizable saved Council Presets (starter preset: **Antigravity Gemini 4 Neon High** + **Claude Opus 5.5 Medium** + **Codex GPT-6.3 Astra Medium** + **Chairman**), delegation-only Advisor & Chairman charters (sub-agents via `delegate_task` to Mistral/DeepSeek Flash 4.1/`1017`/OpenCode/Amp/Pi/InstaBox), autonomous deliberation (**Opening Takes → Cross-Critique 1 → conditional Cross-Critique 2 if conflict remains → Chairman Evidence-Backed Verdict**), background auto-advancement across views (`CouncilAutoRunner`), `@handle` direct routing, inline sub-agent activity pills & approvals, collapsed backing threads in the Sidebar under a dedicated **Councils** section, Group + Group Context pre-attachment (`+ New` menus, Group Space header, `Alt+G` Group Context Picker), and automatic `:3774` Desktop ↔ Mobile workspace sync.
- **Multi-Provider Agent Swarm View (`Alt+S`)**: Antigravity-inspired cross-provider, cross-machine Swarm Command Center (`CustomSwarmView.tsx`, `SwarmLaunchModal.tsx`, `swarmEngine.ts`) backed by T3's native `delegate_task` (`mode: "async"`, `completionWake: "always"`, `isolation: "worktree" | "shared"`, plus remote linked-machine delegation across connected peers) — starts every swarm in **Planning** mode (conversational architecture brainstorming + read-only research workers across enabled lanes) before flipping to **Executing** (`Approve & Execute`) and pinned **`@verifier`** sign-off; live zero-hardcoding **Machine × Provider × Model × Effort** worker lanes, customizable per-swarm concurrency cap (`4 / 6 / 8`, `1–8`) and cross-swarm shared per-lane caps (default `2`, with optional per-lane `Separate acct` scope and `Read-Only` safety tags), quota-aware auto-scale/auto-skip (`SubscriptionQuotas`), offline peer failover, multi-swarm **Top Switcher Strip + `All Swarms` Overview Grid + `Fleet Pool` Popover**, 4-tab Companion Deck (**Pool & Slots**, **Workers**, **Board**, **Graph**), Mobile `Orchestrator | Deck` toggle, collapsible Sidebar **Swarms** section, and `:3774` Desktop ↔ Mobile sync.
- **Amp Threads Viewer (`Alt+A`)**: Full interactive Amp External API v2 viewer (`CustomAmpView.tsx`, `ampApi.ts`, `ampApi.test.ts`) directly inside T3 Code — connects with a device-local Personal Access Token (or M2M token, never synced to `:3774`) via the `:3774/api/amp-proxy/*` CORS pass-through (with direct fallback & custom workspace domain support); lists and paginates threads with **collapsed-by-default parent → child nesting** (`▸`/`▾` + lazy sub-thread loading + `Roots only` orphan toggle), **true recency sorting** (`Most recent`, `Last user msg`, `Updated`, `Created`, `Most msgs`, `Title A–Z`), **Canvas-style multi-select filters** (Status, Repos, Hosts / Cloud Orbs, Labels, T3 Groups, `Last`/`Older than` activity window + `hrs…`, ACP scope) + **Saved Lenses**, **live T3 ACP cross-linking** (`T3 · <Group/Project>` badges & 1-click `Open in T3 ↗`), **progressive unlimited message streaming** (instant Page 1 paint, per-thread memory cache, 1-request tail polling, 60fps tail-windowed rendering, `Chat only` / `Thinking` / `Tools` / `JSON` toggles, Markdown export), resumable attachment uploads, **+ New Orb** launch modal, and follow-up / mid-turn **`Steer`** replies.
- **Capy Native UI (`Alt+Y`) & Native ACP Pairing**: Full Capy-native OpenAPI v1 surface (`CustomCapyView.tsx`, `CapySecondaryTabs.tsx`, `capyApi.ts`, `capyApi.test.ts`) backed by `:3774/api/capy-proxy/*` (SSE streaming pass-through + Private Network Access CORS) and origin-locked loopback/Tailnet `/api/capy-acp-key` + `/api/capy-acp-sessions` sync for the native `capy-acp` T3 Code provider (live 65+ models with billing routes, projects, captains, Cloud Machine sizes `small`–`bigguy`, and registered Docks in Fleet Canvas, Composer, Groups, Council & Swarm) — includes 7 tabs (**Threads** with Capy 3×3 animated dot-grid statuses, All/Needs-You/Unread/T3-ACP views, live Folders & Pinned folder membership, quick Captains jump bar, direct SSE reconciliation without refetch storms, above-composer Needs-You & Queued/Steered strips, Message Edit + Version history, Attachments drawer & downloads, 3-level live SSE Subagents, Attach/Detach Project, Subscribe/Join/Unread/TakeOver/Rename/Archive, Capy-native composer shortcuts `Enter`/`⌘↵`/`⌥↵`, and 1:1 `Open in T3 ↗` ACP linking; **Captains** with direct Captain Chat, live working-crew bar, crew management & Markdown Digest; **Docks & Projects** with 1-click launch + write-only Env Vars CRUD; **Issues** with Labels CRUD, Relations, Timeline & Comments; **Reviews** with PR/Round inspector, Rules/Ignore-Paths CRUD & per-repo Settings; **Automations** with Create/Delete/Restore/Batches/Webhook Rotate/Runs; and **Usage** with Balance KPIs, daily spend bar chart & per-model breakdown).
- **Hoplite Dashboard (`Alt+O`) & Native `hoplite acp` Pairing**: Full Hoplite web-dashboard surface (`CustomHopliteView.tsx`, `HopliteSecondaryTabs.tsx`, `hopliteApi.ts`, `hopliteApi.test.ts`) backed by `:3774/api/hoplite-proxy/*` (REST + dual-stream SSE), `:3774/api/hoplite-acp-proxy` (Streamable HTTP ACP extensions), and origin-locked `/api/hoplite-terminal-ws/:threadId` TLS relay — supports server-side member CLI key (`hoplite login`) auth, device-local Personal key (`hop_...`), or Hybrid mode, authoritative 1:1 T3 ACP cross-linking (`T3 · <Group>` + `Open in T3 ↗`), 5 main tabs (**Threads** with live SSE drafts, un-truncated `_hoplite/tool/detail`, inline approvals & structured questions, `Steer` / shared `Queue` / `Stop` / `Retry` / `Compact`, presigned attachments, and a 6-panel right inspector for **Diff**, **PR & Auto-Fix Loop**, **Managed Preview**, **Checkpoints & Recovery**, **Interactive Ghostty Sandbox Terminal + `_hoplite/sandbox/exec`**, and **Thread Usage & Spend Limit**; **Swarms**; **Automations**; **Projects & Config**; and **Usage & Billing**).
- **Unified Bottom-Bar Custom Views Menu (`CustomOuterShell.tsx`)**: Consolidates **Home**, **Agent Feed**, **Fleet Canvas**, **Agent Swarm**, **Advisory Council**, **Amp Threads**, **Capy**, **Hoplite**, and **Zen Mode** into a single responsive **`Custom Views ▴`** pop-up menu (compact `Views ▴` on narrow mobile screens, active view pill + live Swarm/Council badge when active) beside the separate **`Group`** (`Alt+G`) composer context button, preserving all `Alt+…` keyboard shortcuts and keeping the bottom bar uncluttered as new views are added.
- **Group → Space Overview**: Click any Group's grid icon (or Home Space tile) for a dedicated canvas with editable scratchpad, subgroup tabs, group-scoped **Needs you** cards, parent/child thread tree, **`Council`**, **`+ New in Group`**, **`+ New w/ Context`**, and **`Copy Ref`**.
- **Attach Group Context (`Alt+G`)**: From any thread or draft composer, inject a Group's active threads (and optional scratchpad note) as native `<t3_context kind="thread">` chips in one click.
- **Deliberate Tab Bar (`CustomTabBar`)**: Regular sidebar clicks navigate normally without cluttering the bar. Open tabs deliberately via **`+ Pin tab`**, `Ctrl+Click` / middle-click on a thread, hover tab icon, or right-click **Open in Tab**.
- **True Zen Mode (`Alt+Z`)**: Hides left sidebar, right panel, right details card, bottom terminal, top tab bar, and bottom status bar — leaving only the chat window + a floating **Exit Zen** pill, and restoring your exact pre-Zen panel layout on exit.
- **Global Subscription Quotas & Per-Thread Token Telemetry**: Bottom status bar shows always-visible per-provider subscription quota pills (tightest window, micro-bar, severity highlights, bottleneck-first sorting, stale-aware background auto-refresh, and a portaled compact Quotas pop-up) right beside the compact context window + thread/turn breakdown popover.

### Keyboard Shortcuts
| Shortcut | Action |
|---|---|
| `Alt+H` | Toggle Home surface |
| `Alt+F` | Toggle Agent Feed (`←`/`→` or `k`/`j` cards, `e` Settle, `a` Archive, `o` Open, `r` Reply) |
| `Alt+C` | Toggle Fleet Canvas (`←↑↓→`/`hjkl` spatial jump, `Tab` linked threads, `g` jump hints, `s` Select, `Ctrl+G` Assemble Group, 2-finger swipe / `Space+drag` pan, pinch / `Ctrl+scroll` zoom, `m` Minimap, `f` Fit, `Shift+F` Tidy, `Enter` Quick View, `n` new, `+`/`b` branch, `c` link) |
| `Alt+K` | Toggle Advisory Council surface |
| `Alt+S` | Toggle Agent Swarm surface (`Alt+Shift+[` / `]` to cycle active swarms) |
| `Alt+A` | Toggle Amp Threads Viewer (External API v2) |
| `Alt+Y` | Toggle Capy Control Plane (API v1: Threads, Docks, Captains, Issues, Reviews, Automations) |
| `Alt+O` | Toggle Hoplite Dashboard (REST + SSE + ACP: Threads, Diff, PR Auto-Fix, Previews, Checkpoints, Ghostty Sandbox Terminal, Swarms, Automations) |
| `Alt+M` | Toggle Unified Redesigned Model Picker (also re-enables after clicking `Stock`) |
| `Alt+G` | Open Attach Group Context picker (works inside composer & Canvas Quick View) |
| `Alt+Z` | Toggle True Zen Mode |
| `Alt+N` | Jump to next thread waiting for approval/input |
| `Alt+W` | Close active pinned tab |
| `Alt+[` / `Alt+]` | Cycle pinned tabs |
| `Alt+1`..`9` | Toggle group filter #1..9 |
| `Alt+0` | Reset all filters |
| `Esc` | Close modal / surface / exit Select mode |

---

## Install & Use (Any Linux / macOS T3 Code Desktop)

1. **Download, verify SHA-256, and extract** into `~/.local/share/t3code-custom-frontend`:
   ```bash
   set -euo pipefail
   BASE="https://github.com/thelaggingway/t3code/releases/download/custom-frontend-latest"
   TARGET="$HOME/.local/share/t3code-custom-frontend"
   PREV="$HOME/.local/share/t3code-custom-frontend.prev"
   TMP=$(mktemp -d)
   STAGE=$(mktemp -d "${TARGET}.staging.XXXXXX")
   trap 'rm -rf "$TMP" "$STAGE"' EXIT

   curl -fsSL "$BASE/VERSION" -o "$TMP/VERSION"
   curl -fsSL "$BASE/SHA256SUMS" -o "$TMP/SHA256SUMS"
   curl -fsSL "$BASE/t3code-custom-frontend.tar.gz" -o "$TMP/t3code-custom-frontend.tar.gz"

   (cd "$TMP" && sha256sum -c SHA256SUMS)
   tar -xzf "$TMP/t3code-custom-frontend.tar.gz" -C "$STAGE"
   test -f "$STAGE/index.html"
   cp "$TMP/VERSION" "$STAGE/VERSION"

   [ -d "$TARGET" ] && rm -rf "$PREV" && mv "$TARGET" "$PREV"
   mv "$STAGE" "$TARGET"
   echo "Installed $(cat "$TARGET/VERSION") -> $TARGET"
   ```

2. **Activate in T3 Code Desktop**:
   - Open the menu bar (tap `Alt` on Linux) → **View → Use Custom Frontend…**
   - Paste the absolute path to `~/.local/share/t3code-custom-frontend` (e.g. `/home/<you>/.local/share/t3code-custom-frontend`).
   - T3 Code Desktop watches `index.html` and auto-reloads whenever you update that directory.

3. **Rollback anytime**:
   - **Stock UI (1-click)**: **View → Restore Bundled Frontend**
   - **Previous custom build**: `mv ~/.local/share/t3code-custom-frontend{,.bad} && mv ~/.local/share/t3code-custom-frontend{.prev,}`
