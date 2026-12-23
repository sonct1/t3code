# Ascend

**An unofficial custom frontend for T3 Code: run every agent from one workspace.** Not affiliated with, endorsed by, or maintained by T3 Tools, Inc.

Ascend is a **personal frontend overlay** for T3 Code Desktop (`thelaggingway/t3code`, branch `custom-frontend`). It sits on top of stock [`pingdotgg/t3code`](https://github.com/pingdotgg/t3code). Nothing underneath changes: same desktop binary, same server, same mobile apps, same contracts, same providers.

Load this UI with **View → Use Custom Frontend…**. This guide describes the branch. The downloadable build can lag behind it. Check the release `VERSION` against your desktop version before installing. Only load a build you trust: it runs with desktop permissions.

- **Frontend-only guarantee**: No fork changes to `apps/desktop`, `apps/server`, `apps/mobile`, `apps/mobile-nitro`, or `packages/*`. Overlay code is `apps/web/src/custom/` plus a thin mount in `apps/web/src/components/AppSidebarLayout.tsx`. Release automation is `.github/workflows/custom-frontend.yml`. Overlay docs are this file, [`CUSTOM_FRONTEND_CHANGELOG.md`](./CUSTOM_FRONTEND_CHANGELOG.md), the README callout, the `AGENTS.md` fork note, and screenshots in [`docs/custom-frontend/`](./docs/custom-frontend/).
- **Nightly checks**: GitHub Actions checks for a new upstream `v*-nightly.*` tag every six hours. It skips scheduled builds when the branch already includes the tag. After a successful rebase, typecheck and build, it publishes to [`custom-frontend-latest`](https://github.com/thelaggingway/t3code/releases/tag/custom-frontend-latest). Documentation-only pushes do not trigger a release.
- **Summit design credit**: The Summit visual system and 5-layout architecture (`Ridge`, `Vista`, `Traverse`, `Drift`, `Horizon`) are based on the design methodology and interactive prototype shared by [Fayeque Peerzade (`@fayequepeerzade`)](https://x.com/fayequepeerzade), wired end-to-end across this custom frontend overlay on desktop and mobile.
- **Rollback**: **View → Restore Bundled Frontend** unloads the overlay. **Stock** restores the native sidebar and chat while the custom build stays loaded. The installer below keeps the previous build in `~/.local/share/t3code-custom-frontend.prev`.

See [`CUSTOM_FRONTEND_CHANGELOG.md`](./CUSTOM_FRONTEND_CHANGELOG.md) for the dated UI history.

## What this fork does not change

- T3 Code's WebSocket server, orchestration, providers, Git, auth, T3 Connect, and mobile clients.
- Wire contracts (`packages/contracts`) and client-runtime.
- Upstream user/internal docs (`docs/user/`, `docs/internals/`, `docs/operations/`) except that they keep applying to the stock product this overlay runs against.

If a feature needs a server route, desktop IPC, or contract change, it does not belong in this overlay. Optional Desktop ↔ phone workspace sync and Amp/Capy CORS pass-through use a **local `:3774` sidecar** that is not part of this repo (see [Local `:3774` sidecar](#local-3774-sidecar-optional-companion)).

## For agents working in this checkout

1. Read this file and the fork note at the top of [`AGENTS.md`](./AGENTS.md) before editing.
2. Put new UI in `apps/web/src/custom/`. Do not expand the upstream diff past `AppSidebarLayout.tsx`.
3. Do not edit `apps/server`, `apps/desktop`, `apps/mobile*`, or `packages/*` for overlay work.
4. Register new surfaces in `customViews.tsx` (menus, sidebar, rail), add their keyboard shortcut to `CustomOuterShell`, and, if they need persistence, `workspaceStore.ts`.
5. Update this guide and add a dated `CUSTOM_FRONTEND_CHANGELOG.md` entry in the same change as any user-visible overlay change.
6. Leave `docs/user/` and `docs/internals/` alone unless a nightly rebase made stock guidance false.

---

## Visual Tour

### Home (`Alt+H`) and New Thread

Home starts a thread, shows what is blocked on you, and lists what is ready to review. The new-thread screen keeps the stock composer and adds recent work below it.

![Home in the light theme](./docs/custom-frontend/home-light.png)

![New thread in the dark theme](./docs/custom-frontend/new-thread-dark.png)

### 5 Summit Layouts & Top-Right Views Directory

Switch between **Ridge**, **Vista**, **Traverse**, **Drift** and **Horizon** — or mix any sidebar with any Home layout — from the top-right **Layout** menu alongside the searchable **Views** directory.

![Top-right Summit Layout switcher with Vista active](./docs/custom-frontend/layout-switcher.png)

![Top-right searchable Views directory](./docs/custom-frontend/views-directory.png)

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

Single zero-upstream model picker shared across Composer, Council, and Swarm — horizontal provider strip, cross-provider search, Favorites/Recent with `#N` badges and `@alias` tags, 1-click hover effort pills, heat-gradient **Reasoning Effort** slider, wrapping footer chips (Fast, Ultracode, Capy Cloud Machine / Project / Captain / Delivery / Speed), and a color-toned **Permissions** slider.

![Unified Redesigned Model Picker](./docs/custom-frontend/model-picker.png)

### Amp Threads (`Alt+A`)

Amp External API v2 viewer inside T3 Code: collapsed parent → child tree, Canvas-style filters, live `Open in T3 ↗` ACP linking, unlimited streamed transcripts, **+ New Orb**, and mid-turn **Steer**. PAT/M2M tokens stay on this device; requests go through `:3774/api/amp-proxy/*` when that sidecar is up.

### Capy Native UI (`Alt+Y`)

Capy OpenAPI v1 control plane: Threads (Folders, Needs You, versions, attachments, SSE subagents), Captains, Docks & Projects, Issues, Reviews, Automations, and Usage charts. Syncs `~/.config/capy/api-key` for the native `capy-acp` provider via `:3774`.

---

## What's Included

### Desktop chat previews

Open an image from chat or use **Expand file preview** in the file panel. Drag the title to move the window, double-click it to maximize or restore, and drag any edge or corner to resize. Image and file windows remember their sizes separately on this device. Press Esc to dismiss the expanded view.

Use **−** and **+** to zoom, or click the percentage for 100%. For images, use **Fit image**, Ctrl + wheel or trackpad pinch, and drag a zoomed image to pan. Text, code and Markdown previews scale independently of the chat. PDFs retain their document controls. Narrow screens and drawing mode keep the original viewer layout. Shrinking the app below 640 px dismisses a file expanded from the side panel. Widening the app leaves it in the panel.

### Sidebar & Organization (`CustomSidebarShell`)

- **4 Sidebar Modes**: **Groups** (custom cross-environment folders), **Projects**, **Envs** (machines/servers), and **Stock** (1-click fallback to native T3 Code sidebar), switched from one control under the search box.
- **5 Summit layouts** (top-right **Layout** pill, the sidebar footer, or the bottom bar on phones):
  - **Ridge** (default): named views above the thread list. Home has a centered composer.
  - **Vista**: a slim icon rail, so the page gets the width. **Threads** opens the full list, groups and filters over the page, and the repository icons open it for one repository. Home puts the composer beside your activity.
  - **Traverse**: every view on a colored rail beside a dedicated thread column. Home adds task shortcuts.
  - **Drift**: a floating card with an icon strip and a timeline of threads. Home shows projects as cards.
  - **Horizon**: a repository switcher on top, short sections with **Show more**, and a quota meter above the footer. Home has a taller panorama. **New thread** starts in the chosen repository.
  - **Mix and match** pairs any sidebar with any Home. The same menu sets **Comfortable** or **Compact** rows, light or dark theme, and mountain scenery. These choices stay on this device. On phones, Vista opens as the full drawer.
- **New thread menu**: the arrow beside **New thread** launches a swarm or council, adds a group or project, or attaches group context.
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

- **Home Surface (`Alt+H`)**: Starts work and clears it. The launcher takes a prompt, a project and an optional group, then hands them to the stock composer, so model, checkout, permissions and attachments stay yours to set. Below it: inline **Needs you** cards (live Approve/Decline and question options), tabs for **Ready for review** (with settle and archive), **Working** and **All recent** in a configurable window (default `24h`), **Spaces**, and the stale-idle sweep.
- **New thread landing**: the stock new-thread screen gains recent, waiting and pinned threads under the composer.
- **Agent Feed (`Alt+F`)**: Mobile-first & desktop swipeable card feed (**horizontal `←`/`→` swipe** for cards, free vertical scroll inside each card, **`Show more`** full-thread expansion, real provider icons on **`Open ↗`**, top-right **`⋮`** thread actions menu, **`+ New`** button, collapsible full multi-select filters + **custom saved Feed lenses**, and inline reply bar).
- **Fleet Canvas (`Alt+C`)**: Infinite pan/zoom workspace canvas with full [`Lxvi101/t3-grid`](https://github.com/Lxvi101/t3-grid) parity plus unified spatial workflows — **Dynamic `Arrange ▾`** (**Group by** `Groups`, `Projects`, `Machines`, `Status`, `Labels`, `Flat` × **Arrangement** `Auto Tree+Grid`, `Kanban Columns`, `Compact Grid`, `Hub & Spoke Radial`, `Timeline` × **Sort** `Recent`, `Priority`, `A–Z` × **Map spread** `Compact` vs `Islands`), **GTA-style Dynamic Districts / Islands** (frames auto-expand in every direction as threads, Ghostty PTY terminals, dev-server web previews, rich notes, and pinned panels grow inside them; drag frame headers to move entire districts, drag bottom-right corner handles to resize workspace, double-click headers to zoom to a district, with automatic collision-free repulsion so neighbors never overlap), **Interactive Bottom-Right District Atlas Minimap (`m`)** (live radar showing districts, labels, threads, terminals, previews, pinned panels, notes, pinned quotas tile, and draggable viewport box + 1-click **`Compact | Islands`** switch, **`Fit`**, and a collapsible clickable district quick-jump list), **Figma-style Snap-to-Alignment guides** (collision-free frame-relative pinning + panel snapping, `Alt` bypass), **Real Interactive Ghostty PTY Terminals** (`Terminal → Machine → Project/Root` on empty canvas & **`Terminal here`** tethered to any thread card in its `cwd`/worktree), **Tethered Per-Thread Floating & Pinnable Panels** (surfaced from card hover bar, right-click, and `+` spoke menu: **Session Output**, **Git Changes**, **Per-Thread Web Preview** w/ remembered URLs, **Rich Notes** w/ interactive checklists & pasted/dropped screenshots, and live **Browser Tab / Device Viewers**), **Quick View** inline native thread & draft composer, **`+ New thread` (`n`)**, **`+` spoke branching** (optional `<t3_context>` carry-over), synced **conceptual links** (`c`), **full sidebar filter & right-click parity** (including custom `hrs…` time & `Sync sidebar`), **marquee multi-select** (`s` / `Shift+drag`), **cross-frame drag-and-drop**, **presentation-style Group Assembly** (`Ctrl+G`, 10 colors, 16 icons), **per-card `Context %` badges** & **resizable cards**, **drag-from-shelf onto canvas**, live **Machine headroom** + opt-in **`Monitor GPU`** & upgraded **`Usage` + First-Class `Subscriptions` Canvas Island** (live bottleneck `%` badge on toolbar button, compact `Limits` ledger, and a visible-by-default draggable/resizable **`Subscriptions`** district/island selectable just like any group across the District Atlas, mobile Island Pager, and `List` view — toggleable via `Usage`), **inline 1-click approvals**, **native 2-finger touchpad 2D pan + pinch-to-zoom** (plus `Space+drag` pan), **`Tidy layout` (`Shift+F`)**, full keyboard navigation (`←↑↓→`/`hjkl` spatial jump, `Tab` linked neighbors, `g` jump hints), and **Mobile-Responsive Fleet Canvas (`CanvasMobileUI.tsx`)** (true 2-finger touch pinch-to-zoom + 2-finger pan, touch-safe 1-finger pan without accidental card ripping, long-press & `⋯` bottom-sheet action menus, compact 2-row mobile header clear of T3's sidebar toggle, 1-tap **`Map | List`** District Outline companion view, adaptive 1/2/3-column mobile islands with priority auto-focus, swipeable bottom Island Pager (`‹ District N/M ›`) + horizontal flick hopping, 3-tier semantic zoom with high-contrast cluster cards and translucent bird's-eye district banners, 1-tap **`Fold N quiet`** / **`+N quiet`** per-island thread folding, full-bleed `100dvh` Quick View with always-accessible `← Canvas` & `×` close controls, and a floating `← Canvas` return pill when opening threads full-screen from Canvas).
- **Unified Redesigned Model Picker (`CustomModelPicker.tsx`, `CustomStepSlider.tsx`, `CustomComposerModelPicker.tsx`, `Alt+M`)**: Zero-upstream-file replacement for the composer model & permissions picker (works across all new threads, existing threads, and Fleet Canvas Quick View via capture-phase trigger interception, with 1-click `Stock` fallback) AND unified across **Advisory Council** (`CouncilLaunchModal.tsx`) and **Agent Swarm** (`SwarmLaunchModal.tsx`) — featuring a horizontal scrollable top provider icon strip (Favorites + all enabled providers), instant cross-provider search, inline hover effort bars on every model row for 1-click model + effort picking, a stacked bottom cool-to-warm `CustomStepSlider` for reasoning effort across all built-in and ACP providers (`reasoningEffort`, `effort`, `thought_level`, `variant`, `thinking`, `reasoning-effort`), a wrapping multi-row footer showing all extra provider controls without clipping (Fast/Speed, Ultracode, Cyber, Mistral/Perch/Amp options, and Capy's **Cloud Machine** `small`–`bigguy`, **Host / Dock**, **Capy Project**, **Captain**, **Delivery**, and **Speed**), multi-model fan-out support on new drafts, a color-coded Permissions `CustomStepSlider`, and **Favorites power tools**: 1-indexed `#N` badges (matching `~/.t3/userdata/settings.json`), inline `@alias` tags with composer autocomplete, saved effort/option presets per favorite (`favoritePresets`, synced over `:3774`), `Select` + `Insert for subagents` / `Copy` in the ★ Favorites tab (exact `delegate_task` snippets), and `★ From Favorites` quick-add in Council (`+ Add Advisor`) and Swarm (`+ Add Lane`).
- **Advisory Council View (`Alt+K`)**: Unified group-chat surface (`CustomCouncilView.tsx`, `CouncilLaunchModal.tsx`, `councilEngine.ts`) backed by real top-level T3 threads (1 per seat) with zero hardcoded models — live dynamic provider/model/reasoning-effort pickers, **Grid vs Stream** layout toggle (side-by-side advisor columns on large screens, default **Grid**; vertical **Stream** for a single timeline), customizable saved Council Presets (starter preset: **Antigravity Gemini 4 Neon High** + **Claude Opus 5.5 Medium** + **Codex GPT-6.3 Astra Medium** + **Chairman**), delegation-only Advisor & Chairman charters (sub-agents via `delegate_task` to Mistral/DeepSeek Flash 4.1/`1017`/OpenCode/Amp/Pi/InstaBox), autonomous deliberation (**Opening Takes → Cross-Critique 1 → conditional Cross-Critique 2 if conflict remains → Chairman Evidence-Backed Verdict**), background auto-advancement across views (`CouncilAutoRunner`), `@handle` direct routing, inline sub-agent activity pills & approvals, collapsed backing threads in the Sidebar under a dedicated **Councils** section, Group + Group Context pre-attachment (`+ New` menus, Group Space header, `Alt+G` Group Context Picker), and automatic `:3774` Desktop ↔ Mobile workspace sync.
- **Multi-Provider Agent Swarm View (`Alt+S`)**: Antigravity-inspired cross-provider, cross-machine Swarm Command Center (`CustomSwarmView.tsx`, `SwarmLaunchModal.tsx`, `swarmEngine.ts`) backed by T3's native `delegate_task` (`mode: "async"`, `completionWake: "always"`, `isolation: "worktree" | "shared"`, plus remote linked-machine delegation across connected peers) — starts every swarm in **Planning** mode (conversational architecture brainstorming + read-only research workers across enabled lanes) before flipping to **Executing** (`Approve & Execute`) and pinned **`@verifier`** sign-off; live zero-hardcoding **Machine × Provider × Model × Effort** worker lanes, customizable per-swarm concurrency cap (`4 / 6 / 8`, `1–8`) and cross-swarm shared per-lane caps (default `2`, with optional per-lane `Separate acct` scope and `Read-Only` safety tags), quota-aware auto-scale/auto-skip (`SubscriptionQuotas`), offline peer failover, multi-swarm **Top Switcher Strip + `All Swarms` Overview Grid + `Fleet Pool` Popover**, 4-tab Companion Deck (**Pool & Slots**, **Workers**, **Board**, **Graph**), Mobile `Orchestrator | Deck` toggle, collapsible Sidebar **Swarms** section, and `:3774` Desktop ↔ Mobile sync.
- **Amp Threads Viewer (`Alt+A`)**: Full interactive Amp External API v2 viewer (`CustomAmpView.tsx`, `ampApi.ts`, `ampApi.test.ts`) directly inside T3 Code — connects with a device-local Personal Access Token (or M2M token, never synced to `:3774`) via the `:3774/api/amp-proxy/*` CORS pass-through (with direct fallback & custom workspace domain support); lists and paginates threads with **collapsed-by-default parent → child nesting** (`▸`/`▾` + lazy sub-thread loading + `Roots only` orphan toggle), **true recency sorting** (`Most recent`, `Last user msg`, `Updated`, `Created`, `Most msgs`, `Title A–Z`), **Canvas-style multi-select filters** (Status, Repos, Hosts / Cloud Orbs, Labels, T3 Groups, `Last`/`Older than` activity window + `hrs…`, ACP scope) + **Saved Lenses**, **live T3 ACP cross-linking** (`T3 · <Group/Project>` badges & 1-click `Open in T3 ↗`), **progressive unlimited message streaming** (instant Page 1 paint, per-thread memory cache, 1-request tail polling, 60fps tail-windowed rendering, `Chat only` / `Thinking` / `Tools` / `JSON` toggles, Markdown export), resumable attachment uploads, **+ New Orb** launch modal, and follow-up / mid-turn **`Steer`** replies.
- **Capy Native UI (`Alt+Y`) & Native ACP Pairing**: Full Capy-native OpenAPI v1 surface (`CustomCapyView.tsx`, `CapySecondaryTabs.tsx`, `capyApi.ts`, `capyApi.test.ts`) backed by `:3774/api/capy-proxy/*` (SSE streaming pass-through + Private Network Access CORS) and origin-locked loopback/Tailnet `/api/capy-acp-key` + `/api/capy-acp-sessions` sync for the native `capy-acp` T3 Code provider (live 65+ models with billing routes, projects, captains, Cloud Machine sizes `small`–`bigguy`, and registered Docks in Fleet Canvas, Composer, Groups, Council & Swarm) — includes 7 tabs (**Threads** with Capy 3×3 animated dot-grid statuses, All/Needs-You/Unread/T3-ACP views, live Folders & Pinned folder membership, quick Captains jump bar, direct SSE reconciliation without refetch storms, above-composer Needs-You & Queued/Steered strips, Message Edit + Version history, Attachments drawer & downloads, 3-level live SSE Subagents, Attach/Detach Project, Subscribe/Join/Unread/TakeOver/Rename/Archive, Capy-native composer shortcuts `Enter`/`⌘↵`/`⌥↵`, and 1:1 `Open in T3 ↗` ACP linking; **Captains** with direct Captain Chat, live working-crew bar, crew management & Markdown Digest; **Docks & Projects** with 1-click launch + write-only Env Vars CRUD; **Issues** with Labels CRUD, Relations, Timeline & Comments; **Reviews** with PR/Round inspector, Rules/Ignore-Paths CRUD & per-repo Settings; **Automations** with Create/Delete/Restore/Batches/Webhook Rotate/Runs; and **Usage** with Balance KPIs, daily spend bar chart & per-model breakdown).
- **Hoplite Dashboard (`Alt+O`) & Native `hoplite acp` Pairing**: Full Hoplite web-dashboard surface (`CustomHopliteView.tsx`, `HopliteSecondaryTabs.tsx`, `hopliteApi.ts`, `hopliteApi.test.ts`) backed by `:3774/api/hoplite-proxy/*` (REST + dual-stream SSE), `:3774/api/hoplite-acp-proxy` (Streamable HTTP ACP extensions), and origin-locked `/api/hoplite-terminal-ws/:threadId` TLS relay — supports server-side member CLI key (`hoplite login`) auth, device-local Personal key (`hop_...`), or Hybrid mode, authoritative 1:1 T3 ACP cross-linking (`T3 · <Group>` + `Open in T3 ↗`), 5 main tabs (**Threads** with live SSE drafts, un-truncated `_hoplite/tool/detail`, inline approvals & structured questions, `Steer` / shared `Queue` / `Stop` / `Retry` / `Compact`, presigned attachments, and a 6-panel right inspector for **Diff**, **PR & Auto-Fix Loop**, **Managed Preview**, **Checkpoints & Recovery**, **Interactive Ghostty Sandbox Terminal + `_hoplite/sandbox/exec`**, and **Thread Usage & Spend Limit**; **Swarms**; **Automations**; **Projects & Config**; and **Usage & Billing**).
- **Views directory (`SummitViewsDirectory.tsx`, `customViews.tsx`)**: **Views** in the top-right corner of every screen, and in the bottom bar. One searchable list of custom views, launch actions, group spaces, development pages (pull requests, issues, workflows, usage) and settings. Arrow keys move, `Enter` opens the first match and `Esc` closes only the directory. The directory, the sidebar and the icon rails read one registry, so a new view is added once in `customViews.tsx`.
- **Group → Space Overview**: Click any Group's grid icon (or Home Space tile) for a dedicated canvas with editable scratchpad, subgroup tabs, group-scoped **Needs you** cards, parent/child thread tree, **`Council`**, **`+ New in Group`**, **`+ New w/ Context`**, and **`Copy Ref`**.
- **Attach Group Context (`Alt+G`)**: From any thread or draft composer, inject a Group's active threads (and optional scratchpad note) as native `<t3_context kind="thread">` chips in one click.
- **Deliberate Tab Bar (`CustomTabBar`)**: Regular sidebar clicks navigate normally without cluttering the bar. Open tabs deliberately via **`+ Pin tab`**, `Ctrl+Click` / middle-click on a thread, hover tab icon, or right-click **Open in Tab**. The bar hides in the chat while no tabs are open, and **Views** and **Layout** move into the chat header; use **Pin tab** in the bottom bar to start one.
- **True Zen Mode (`Alt+Z`)**: Hides left sidebar, right panel, right details card, bottom terminal, top tab bar, and bottom status bar — leaving only the chat window + a floating **Exit Zen** pill, and restoring your exact pre-Zen panel layout on exit.
- **Global Subscription Quotas & Per-Thread Token Telemetry**: Bottom status bar shows always-visible per-provider subscription quota pills (tightest window, micro-bar, severity highlights, bottleneck-first sorting, stale-aware background auto-refresh, and a portaled compact Quotas pop-up) right beside the compact context window + thread/turn breakdown popover. In the composer, the thread token meter uses a neutral progress ring with the context count and opens a T3-style popup that keeps Thread totals and Last turn details.
- **Summit visual system (`summit.css`)**: Custom sidebar modes set `html[data-custom-polish="true"]`, which maps the Summit palette onto T3 Code's own theme tokens for light and dark, uses Figtree as the default interface font, and paints the ridgeline scenery on Home and new threads. A theme or font chosen in Settings always wins. Scenery can be turned off in the **Layout** menu. Stock mode sets the value to `false`, which removes all of it.

### Keyboard Shortcuts

| Shortcut          | Action                                                                                                                                                                                                                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Alt+H`           | Toggle Home surface                                                                                                                                                                                                                                                                     |
| `Alt+F`           | Toggle Agent Feed (`←`/`→` or `k`/`j` cards, `e` Settle, `a` Archive, `o` Open, `r` Reply)                                                                                                                                                                                              |
| `Alt+C`           | Toggle Fleet Canvas (`←↑↓→`/`hjkl` spatial jump, `Tab` linked threads, `g` jump hints, `s` Select, `Ctrl+G` Assemble Group, 2-finger swipe / `Space+drag` pan, pinch / `Ctrl+scroll` zoom, `m` Minimap, `f` Fit, `Shift+F` Tidy, `Enter` Quick View, `n` new, `+`/`b` branch, `c` link) |
| `Alt+K`           | Toggle Advisory Council surface                                                                                                                                                                                                                                                         |
| `Alt+S`           | Toggle Agent Swarm surface (`Alt+Shift+[` / `]` to cycle active swarms)                                                                                                                                                                                                                 |
| `Alt+A`           | Toggle Amp Threads Viewer (External API v2)                                                                                                                                                                                                                                             |
| `Alt+Y`           | Toggle Capy Control Plane (API v1: Threads, Docks, Captains, Issues, Reviews, Automations)                                                                                                                                                                                              |
| `Alt+O`           | Toggle Hoplite Dashboard (threads, sandbox terminal, swarms, automations, projects and usage)                                                                                                                                                                                           |
| `Alt+M`           | Toggle Unified Redesigned Model Picker (also re-enables after clicking `Stock`)                                                                                                                                                                                                         |
| `Alt+G`           | Open Attach Group Context picker (works inside composer & Canvas Quick View)                                                                                                                                                                                                            |
| `Alt+Z`           | Toggle True Zen Mode                                                                                                                                                                                                                                                                    |
| `Alt+N`           | Jump to next thread waiting for approval/input                                                                                                                                                                                                                                          |
| `Alt+W`           | Close active pinned tab                                                                                                                                                                                                                                                                 |
| `Alt+[` / `Alt+]` | Cycle pinned tabs                                                                                                                                                                                                                                                                       |
| `Alt+1`..`9`      | Toggle group filter #1..9                                                                                                                                                                                                                                                               |
| `Alt+0`           | Reset all filters                                                                                                                                                                                                                                                                       |
| `Esc`             | Close modal / surface / exit Select mode                                                                                                                                                                                                                                                |

---

## Local `:3774` sidecar (optional companion)

This overlay does **not** ship a proxy. A separate local process on port **3774** (typically a Tailscale Serve / PWA reverse proxy on the same machine as T3 Desktop) can expose:

| Path                                                                              | Used by               | Purpose                                                                                                                                               |
| --------------------------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/custom-workspace`                                                           | `useWorkspaceSync.ts` | Two-way sync of groups, labels, notes, parent overrides, lenses, Council/Swarm rooms & presets, and favorite presets between Desktop and a phone PWA. |
| `/api/amp-proxy/*`                                                                | `ampApi.ts`           | CORS pass-through to Amp External API v2 (`ampcode.com` or a custom Amp domain).                                                                      |
| `/api/capy-proxy/*`                                                               | `capyApi.ts`          | CORS + SSE pass-through to `https://api.capy.ai/api/v1`.                                                                                              |
| `/api/capy-acp-key`                                                               | `capyApi.ts`          | Origin-locked loopback/Tailnet write of `~/.config/capy/api-key` (mode `0600`) for the native `capy-acp` provider.                                    |
| `/api/capy-acp-sessions`                                                          | `capyApi.ts`          | Map of local ACP `sessionId` → Capy `jam_...` thread ids for `Open in T3 ↗`.                                                                          |
| `/api/hoplite-proxy/*` and `/api/hoplite-acp-proxy`                               | `hopliteApi.ts`       | Hoplite API, event streams and ACP actions.                                                                                                           |
| `/api/hoplite-terminal-status/:threadId` and `/api/hoplite-terminal-ws/:threadId` | `hopliteApi.ts`       | Sandbox terminal status and WebSocket connection.                                                                                                     |

Desktop uses `http://127.0.0.1:3774/...`. Pages on port 3774 use same-origin `/api/...`. Hoplite also tries port 3774 on the same Tailscale host when the page uses standard HTTPS. If the sidecar is down:

- Groups, filters, Canvas, Council, Swarm, Feed, and Home still work (Zustand persist in `t3code:custom-workspace:v1`).
- Amp Tokens stay in device-local `t3code:amp-external-api:v1` and Amp falls back to a direct browser request (often blocked by CORS).
- Capy can retry reads directly at `api.capy.ai`. It does not replay writes after a proxy failure. ACP key sync requires the companion.
- Hoplite cannot use the companion's CLI credentials or terminal relay.

Amp PATs/M2M tokens are **never** written into workspace sync.

---

## Network access

The overlay talks to services outside T3 Code only for these optional parts:

| Part        | Talks to                                                                              | When                                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Companion   | `127.0.0.1:3774` on your own machine, or the page's own host when served on port 3774 | At startup, when your groups or layout change, and when you open Capy or Hoplite. Without the companion the call fails and is ignored. |
| Amp Threads | `ampcode.com`, or the Amp address you enter                                           | Only after you add an Amp token.                                                                                                       |
| Capy        | `api.capy.ai`                                                                         | Only after you add a Capy API key.                                                                                                     |
| Hoplite     | `api.hoplite.sh`                                                                      | Only after you add a Hoplite key or sign in with the Hoplite CLI.                                                                      |

Amp, Capy and Hoplite requests go through the companion when it is running. Attachments you add in those views upload to the storage address that service returns.

---

## Overlay source map

| Path                                                                                                   | Role                                                                                                 |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `apps/web/src/components/AppSidebarLayout.tsx`                                                         | Sole upstream mount: custom sidebar, tab bar, main surface, outer shell.                             |
| `apps/web/src/custom/CustomOuterShell.tsx`                                                             | Bottom bar, global `Alt+…` shortcuts, Zen, quotas, `:3774` sync hook, Summit attributes and scenery. |
| `apps/web/src/custom/CustomSidebarShell.tsx`                                                           | Groups / Projects / Envs / Stock sidebars, filters, bulk sweeps.                                     |
| `apps/web/src/custom/summit.css` / `summitScenery.ts` / `fonts/`                                       | Palette, type, layout hooks, generated ridgelines, bundled Figtree (OFL).                            |
| `apps/web/src/custom/customViews.tsx` / `SidebarViews.tsx`                                             | View registry and status signals, and the sidebar list, strip and rail that show them.               |
| `apps/web/src/custom/HomeLauncher.tsx` / `SummitLanding.tsx` / `ThreadTable.tsx`                       | Home launcher, new-thread recents, and the shared thread table.                                      |
| `apps/web/src/custom/SummitTopControls.tsx` / `SummitViewsDirectory.tsx` / `SummitPopover.tsx`         | Top-right **Views** and **Layout**, the views directory, and anchored popovers and menus.            |
| `apps/web/src/custom/summitLayouts.tsx` / `SummitAppearanceMenu.tsx`                                   | The five layouts with their drawings, and the layout and appearance menu.                            |
| `apps/web/src/custom/SidebarPanels.tsx`                                                                | Vista's threads panel, Horizon's repository switcher and quota meter.                                |
| `apps/web/src/custom/useStartNewThread.ts` / `useStockElement.ts`                                      | Starting a thread from any surface, and tracking stock elements that offer no slot.                  |
| `apps/web/src/custom/threadRoute.ts`                                                                   | Decodes route segments. Use it instead of splitting `location.pathname`.                             |
| `apps/web/src/custom/CustomMainSurface.tsx`                                                            | Swaps chat for Home, Feed, Canvas, Swarm, Council, Amp, Capy, Hoplite or Space.                      |
| `apps/web/src/custom/CustomHopliteView.tsx` / `HopliteSecondaryTabs.tsx` / `hopliteApi.ts`             | Hoplite Dashboard.                                                                                   |
| `apps/web/src/custom/CustomTabBar.tsx`                                                                 | Deliberate pinned tabs, `Alt+N` Needs You, and where **Views** and **Layout** sit.                   |
| `apps/web/src/custom/workspaceStore.ts`                                                                | Overlay state (Zustand persist + export/import for `:3774`).                                         |
| `apps/web/src/custom/useCustomThreadsData.ts`                                                          | Live T3 threads adapted for custom filters, nesting, status.                                         |
| `apps/web/src/custom/CustomCanvasView.tsx` + `Canvas*.tsx` / `canvasLayout.ts`                         | Fleet Canvas.                                                                                        |
| `apps/web/src/custom/CustomSwarmView.tsx` / `swarmEngine.ts` / `SwarmLaunchModal.tsx`                  | Agent Swarm.                                                                                         |
| `apps/web/src/custom/CustomCouncilView.tsx` / `councilEngine.ts` / `CouncilLaunchModal.tsx`            | Advisory Council.                                                                                    |
| `apps/web/src/custom/CustomAmpView.tsx` / `ampApi.ts`                                                  | Amp Threads viewer.                                                                                  |
| `apps/web/src/custom/CustomCapyView.tsx` / `CapySecondaryTabs.tsx` / `capyApi.ts`                      | Capy Native UI.                                                                                      |
| `apps/web/src/custom/CustomModelPicker.tsx` / `CustomComposerModelPicker.tsx` / `CustomStepSlider.tsx` | Unified model picker.                                                                                |
| `apps/web/src/custom/CustomHomeView.tsx` / `CustomFeedView.tsx` / `CustomSpaceView.tsx`                | Home, Feed, Group Space.                                                                             |
| `.github/workflows/custom-frontend.yml`                                                                | Nightly rebase, typecheck, static build, `custom-frontend-latest` release.                           |

---

## Install & Use (Any Linux / macOS T3 Code Desktop)

1. **Download, verify SHA-256, and extract** into `~/.local/share/t3code-custom-frontend`:

   ```bash
   set -euo pipefail
   BASE="https://github.com/thelaggingway/t3code/releases/download/custom-frontend-latest"
   TARGET="$HOME/.local/share/t3code-custom-frontend"
   PREV="$HOME/.local/share/t3code-custom-frontend.prev"
   mkdir -p "$(dirname "$TARGET")"
   TMP=$(mktemp -d)
   STAGE=$(mktemp -d "${TARGET}.staging.XXXXXX")
   trap 'rm -rf "$TMP" "$STAGE"' EXIT

   curl -fsSL "$BASE/VERSION" -o "$TMP/VERSION"
   curl -fsSL "$BASE/SHA256SUMS" -o "$TMP/SHA256SUMS"
   curl -fsSL "$BASE/t3code-custom-frontend.tar.gz" -o "$TMP/t3code-custom-frontend.tar.gz"

   if command -v sha256sum >/dev/null; then
     (cd "$TMP" && sha256sum -c SHA256SUMS)
   else
     (cd "$TMP" && shasum -a 256 -c SHA256SUMS)
   fi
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
   - **Windows**: extract the tarball anywhere (for example `%LOCALAPPDATA%\t3code-custom-frontend`) and paste that folder. The bash snippet above is for Linux/macOS.

3. **Rollback anytime**:
   - **Bundled UI**: **View → Restore Bundled Frontend**
   - **Previous custom build**: If the `.prev` folder exists, select it with **View → Use Custom Frontend…** before running another update.

Live-reload from this worktree instead of the tarball: `vp run dev:web`, then paste the printed **Local** URL into **View → Use Custom Frontend…**. That is the stock T3 [custom frontends](./docs/user/custom-frontends.md) flow; this overlay does not change it.

### Local Markdown prompt templates

Desktop can sync custom prompts with a per-user companion at `127.0.0.1:3775/v1/templates`. The companion installs a private `prompt-template-sync.json` containing its bearer token in the local frontend directory. Never include that file in a build or commit. Without it, Prompts stays local. Alt+P shows sync status. The first connection backs up existing custom prompts in localStorage and merges them with Markdown files. Presets stay bundled. Simultaneous edits keep the disk version and save the UI version with a `-local-N` suffix. The companion keeps revisions before edits and deletions. Changes appear in the composer through the usual `::name` completion.
