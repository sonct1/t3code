# Custom Frontend Changelog

All notable UI changes in `thelaggingway/t3code` (`custom-frontend` branch).

## 2026-12-24

- Merged **Open in panel** and **Close** into the single file preview toolbar row alongside zoom, copy, and download; fixed SVG/gallery image zoom and pan edge cases and preserved file preview state when expanding.
- Fixed low-contrast image actions in light mode and stopped expanded files from reopening when the app returns to desktop width.
- Added movable and resizable desktop chat previews with saved sizes, double-click maximize and restore, image zoom controls, and independent scaling for text, Markdown and code.

## 2026-12-23

- **Sidebar right-click context menu** now matches stock `14px` (`text-sm`) menu typography with `size-4` icons, `cursor-pointer`, and visible `hover:bg-foreground/[0.08]` row highlights.
- **Sidebar thread rows** in Comfortable density now keep a uniform 2-line layout (~52px) with 14px titles + timestamp on line 1 and 12px status/model/project/labels on line 2, full-row click targeting, `cursor-pointer` hover affordance, and no desktop hover quick-actions overlay (all actions remain in the right-click menu).
- Added opt-in local Markdown sync for custom prompt templates, with first-run migration, conflict copies and sync status in Prompts.
- **Composer thread token meter** now uses stock `ComposerControl` alignment (matching the model picker's baseline and optical cap-height), shows compact `· XX%` cache hit rate when available for the active provider, derives context via stock `deriveLatestContextWindowSnapshot` (fixing stale/missing `maxTokens`, `/compact`, and `rolled_back` runs), scopes turn breakdowns to the active provider thread, and displays `% used` and `Auto-compact` directly inside the `ThreadDetailsSection` popup.

## 2026-12-22

### Added

- **Views and Layout in the top-right corner** of every screen: the chat, pinned tabs, custom views, and the pull request, issue, workflow and usage pages. They drop their labels when space is short and stay clear of the stock panel buttons. On phones both are in the bottom bar.
- **Views directory**: one searchable list of custom views, launch actions, group spaces, development pages and settings. It replaces the bottom bar's Views menu.
- **Vista and Horizon layouts**, which complete the set of five with Ridge, Traverse and Drift. Vista is a slim icon rail with a pop-over thread list and repository shortcuts. Horizon has a repository switcher, short sections with **Show more**, and a quota meter.
- **A Home page for each layout**: composer beside activity, task shortcuts, project cards, or a panorama. **Mix and match** pairs any sidebar with any Home.
- **Theme** (light, dark or system) in the layout menu.

### Changed

- The sidebar footer's **Layout and density** is now **Layout and appearance** and opens the same menu as the top-right pill.

### Fixed

- **New thread** did nothing visible while Home, Canvas or Feed was open. It now always leaves the open view, falls back to the first live project, and puts the caret in the composer.
- `Esc` left an open menu on screen in Amp, Capy, Hoplite and Fleet Canvas.
- With the sidebar collapsed, its toggle covered the first pinned tab.
- On phones, the model picker ran off the top of the screen and hid its provider tabs and search, the Traverse rail began below an empty band, and the Council composer cut off its hint.
- Agent Feed cards showed raw Markdown such as `**bold**` and `##`. They now render it, in the preview and in the full thread.
- With demo data on, **New thread** on a phone closed the drawer that held its form.

### Documentation

- The overlay is now called **Ascend**. Summit remains the name of its visual system and layouts. The branch, install path and release tag keep their names, so existing installs update as before.
- The guide has a **Network access** section: which outside services the overlay can reach, and when.

## 2026-12-21

### Added

- **Summit visual system** (`summit.css`, `summitScenery.ts`): a light and a dark palette on T3 Code's own theme tokens, Figtree as the default interface font, and generated ridgeline scenery on Home and new threads. A theme or font picked in Settings still wins, and Stock mode removes all of it. Replaces the Glasshouse styles.
- **Layouts and density**: choose **Ridge**, **Traverse** or **Drift**, with two-line or one-line thread rows, from the sidebar footer. The choice stays on this device.
- **Home launcher**: describe a task, pick a project and optional group, and continue in the stock composer with the text and group context already in place.
- **Recent work on the new-thread screen**, with tabs for threads that need you and pinned threads.
- **Search box** always visible in the sidebar, and **Pin tab** in the bottom bar while no tabs are open.

### Changed

- **Sidebar**: views are named rows, launch actions live in one menu beside **New thread**, saved lenses are tabs, and rows show the provider, state and location in two lines. The machine name shows only when more than one machine is linked. Hover actions float over the row, so titles get its full width.
- **Home**: Moving now, Ready for review and Recent are tabs over one table. Needs you moved above them.
- **Views menu, sidebar and Traverse rail** read one list of views (`customViews.tsx`).
- **Tab bar** hides in the chat while no tabs are open, instead of adding an empty second header.
- Section labels use sentence case, 9 to 10px text moved up a step outside the Canvas, and main actions share one color across Swarm, Council, Amp and Capy.

### Fixed

- At the default sidebar width, the Filter, Add project, Select, Collapse and Stock buttons ran under the main pane and could not be clicked.
- Threads started from the CLI or by another agent were not highlighted in the sidebar, never became the active tab, and were not found as the target for group context or the model picker, because their ids are encoded in the URL (`threadRoute.ts`).
- The sidebar toggle was invisible in the light theme.
- Status, label and Canvas district text was too faint in the light theme and now meets 4.5:1.
- On phones, the sidebar toggle covered the titles of Feed, Home, Amp, Capy and Hoplite, the Council composer ran off screen, and Hoplite squeezed its thread pane beside the list.

## 2026-12-19

### Documentation

- Updated the fork guide, screenshot index and install steps. The guide now covers the companion routes for Amp, Capy and Hoplite, Council Grid and Stream layouts, favorite aliases and **From Favorites**, and how Stock mode disables Glasshouse styling without unloading the overlay.

## 2026-12-18

### Added

- **Hoplite Dashboard (`Alt+O`) & Native `hoplite acp` Integration (`hopliteApi.ts`, `hopliteApi.test.ts`, `HopliteSecondaryTabs.tsx`, `CustomHopliteView.tsx`, `types.ts`, `workspaceStore.ts`, `CustomMainSurface.tsx`, `CustomOuterShell.tsx`)**:
  - **Hybrid REST + Dual-Stream SSE + Scoped Streamable HTTP ACP Client**: Connects via `:3774/api/hoplite-proxy/*` and `:3774/api/hoplite-acp-proxy` with server-side member CLI key (`hoplite login`) injection, device-local Personal API key (`t3code:hoplite-api:v1`, never synced), or Hybrid mode; implements Hoplite's exact durable event consistency (`GET /api/events/head` → snapshots → `Last-Event-ID` SSE with heartbeat cursors, `410 cursor_expired` recovery, and separate thread-filtered live draft stream) plus scoped ACP sessions for `Steer`, shared `Queue`, live `session/request_permission` approvals, `_hoplite/tool/detail`, and `compactsContext` warnings.
  - **5-Tab Web-Dashboard Parity Surface & Interactive Ghostty Sandbox Terminal**: Includes **Threads** (live drafts, tool activity cards, run failure cards, inline approvals/questions/queue, model/reasoning/speed/skills/presigned attachments, authoritative `nativeThreadId` T3 ACP cross-linking, and a 6-panel right inspector for **Diff**, **PR & Auto-Fix Loop**, **Managed Preview**, **Checkpoints & Recovery**, **Interactive Ghostty Sandbox Terminal** using `ttyd` binary framing over `:3774/api/hoplite-terminal-ws/:threadId` + `_hoplite/sandbox/exec`, and **Thread Usage & Spend Limit**), **Swarms** (create/promote/chat/stop/children/restore/cost), **Automations** (CRUD/run/executions), **Projects & Config** (Projects, GitHub repos, write-only Env Vars, MCP Servers, Org Skills, Linear, PR Auto-Fix policy, Webhooks), and **Usage & Billing**.

## 2026-12-17

### Added

- **Amp Threads Viewer & Interactive Client (`ampApi.ts`, `ampApi.test.ts`, `CustomAmpView.tsx`, `useCustomThreadsData.ts`, `types.ts`, `Alt+A`)**:
  - **Direct & `:3774` CORS-Proxied Amp External API v2 Client**: Connects to `https://ampcode.com/api/v2` (or custom Amp workspace domains) automatically routing through `:3774/api/amp-proxy/*` (with direct fallback) to work around Amp omitting `Access-Control-Allow-Origin` on `GET`/`POST` responses. Stores PAT/M2M credentials strictly in device-local browser storage (`t3code:amp-external-api:v1`, isolated from `:3774` workspace sync) and verifies actor + scopes (including deprecated scope aliases) via `GET /api/v2/actor`.
  - **Collapsed-by-Default Hierarchy, Recency Sorting, Canvas-Style Filters & T3 ACP Cross-Linking**: Absorbs embedded `v2.Thread[]` `subThreads` objects and `parentThreadID` / `mainThreadID` links into a collapsed-by-default tree (`▸`/`▾` toggle + lazy metadata fetch for unloaded sub-threads + Expand/Collapse All + `Roots only` orphan toggle); sorts roots, children, and Repo groups most-recent first (`Most recent`, `Last user msg`, `Updated`, `Created`, `Most msgs`, `Title A–Z`, optional `Pinned ↑`); adds Canvas-style multi-select filters (Status, Repos, Hosts / Cloud Orbs, Labels, T3 Groups, `Last`/`Older than` + `hrs…` activity window, ACP scope) with **Saved Lenses**; and cross-links live T3 Code ACP Amp sessions via `activeProviderThreadId` (with title/repo fallback) showing `T3 · <Group/Project>` badges and 1-click `Open in T3 ↗`.
  - **Progressive Unlimited Streaming, Cache & Tail-Windowed Transcripts**: Streams pages progressively (`streamAmpThreadMessages`, instant Page 1 paint, no 15-page cap, resumable beyond 250 pages) with a per-thread memory cache for 0ms re-open and 1-request tail-cursor polling; renders the latest 100 visible turns at 60fps (`+150 earlier` / `Show all`) via T3's native `<ChatMarkdown />`, collapsible **Thinking** & paired **Tool Call** cards, 1-click **`Chat only`** toggle, Raw JSON inspection, and Markdown export.
  - **Interactive Orb Launch, Follow-Up & Steer**: Includes **+ New Orb** modal (`POST /api/v2/threads` with project, model, agent mode, effort, speed, visibility, labels, Space ID, and 3-step resumable attachments) plus follow-up & mid-turn **`Steer`** (`steer: true`) composer (`POST /api/v2/threads/{id}/messages`).
- **Capy Native UI & 100% OpenAPI v1 Coverage (`capyApi.ts`, `capyApi.test.ts`, `CapySecondaryTabs.tsx`, `CustomCapyView.tsx`, `CustomModelPicker.tsx`, `types.ts`, `workspaceStore.ts`, `CustomMainSurface.tsx`, `CustomOuterShell.tsx`, `Alt+Y`)**:
  - **Hardened OpenAPI v1 Client & Direct-Reconciling SSE**: Verified against `docs.capy.ai/openapi.json` (3-step presigned `/files` uploads, forward `after=cursor` transcript pagination, direct in-memory SSE transcript reconciliation & delta appending with zero refetch storms, `AbortController` cross-thread race guards, LRU message cache, nullable `FolderEncoded.name` handling for `kind: "pinned"`, and auto-syncing `~/.config/capy/api-key` + 1:1 `/api/capy-acp-sessions` Canvas linking via origin-locked `:3774` proxy).
  - **7-Tab Capy-Native Surface**: **Threads** (3×3 animated dot-grid statuses, All/Needs-You/Unread/T3-ACP views, Folders & Pinned folder membership, quick Captains strip, above-composer Needs-You & Queued/Steered strips, Message Edit + Version history, Attachments drawer + downloads, 3-level live SSE Subagents, Attach/Detach Project, Subscribe/Join/Unread/TakeOver/Rename/Archive, Capy-native composer shortcuts `Enter`/`⌘↵`/`⌥↵`, per-model `reasoningModes` & billing routes, and 1-click `Open in T3 ↗`), **Captains** (direct Captain Chat, live working-crew bar, crew management w/ `confirmAccess`, Markdown Digest), **Docks & Projects** (1-click Dock/Pool launch + Project Env Vars CRUD), **Issues** (Labels CRUD, Relations, Timeline, Comments), **Reviews** (PR/Round inspector, Rules & Ignore-Paths CRUD, per-repo Settings), **Automations** (Create/Delete/Restore/Webhook Rotate, Batches flush/cancel, Runs), and **Usage** (Balance KPIs, daily spend chart, per-model breakdown).
  - **Wrapping Model Picker Footer (`CustomModelPicker.tsx`)**: Converted >2-option speed selectors to compact dropdowns and switched the picker footer to `flex-wrap` with dedicated icons so all Capy ACP controls (**Cloud Machine** `small`–`bigguy`, **Host / Dock**, **Capy Project**, **Captain**, **Delivery**, **Speed**) remain visible without horizontal clipping.
- **Unified Bottom-Bar Custom Views Pop-Up Menu (`CustomOuterShell.tsx`)**:
  - Replaced the growing row of bottom-bar surface buttons (`Home`, `Feed`, `Canvas`, `Swarm`, `Council`, `Amp`, `Capy`, `Zen`) with a single responsive **`Custom Views ▴`** portaled pop-up menu (compact `Views ▴` on narrow mobile screens, active view icon/label + live Swarm/Council status badge when active), keeping **`Group`** (`Alt+G`) separate right beside it and preserving all `Alt+…` shortcuts.

## 2026-12-16

### Fixed

- **Strict Status Filtering for Settled Threads (`filterUtils.ts`, `useCustomThreadsData.ts`, `CustomSidebarShell.tsx`, `CustomCanvasView.tsx`, `workspaceStore.ts`)**:
  - Unified status derivation into `deriveCustomThreadStatus` with upstream `archived > settled > working > idle` precedence so settled threads never misclassify as `working` when stale run or subagent flags exist.
  - Stopped the Sidebar ancestor walk from pulling settled or archived parent threads back into `working + idle` views when a child thread matches; matching children whose parent is filtered out now promote cleanly to root rows.
  - Enforced the active status constraint on Fleet Canvas `basePool` (and removed the `activePinnedSpots` filter bypass) so settled threads never leak onto the Canvas via dragged coordinates, shelf pins, attached notes/terminals/panels, parent hierarchy, or `threadLinks`.
  - Cloned live Sidebar filters into `canvasFilters` atomically when detaching or editing Canvas filters from `Sync sidebar` mode so status selections never snap back to stale filters.

### Added

- **Unified Redesigned Model Picker Across Composer, Advisory Council & Agent Swarm (`CustomStepSlider.tsx`, `CustomModelPicker.tsx`, `CustomComposerModelPicker.tsx`, `Alt+M`)**:
  - **Zero Additional Upstream Files Touched**: Keeps `AppSidebarLayout.tsx` as the sole modified upstream file by mounting `CustomComposerModelPicker` inside `CustomOuterShell` with capture-phase interception of `.group/model-trigger` and `Permissions:` controls across all new draft threads (`/draft/*`), existing threads (`/:envId/:threadId`), and Fleet Canvas Quick View, writing straight to T3's live stores (`useComposerDraftStore`, `draftFanoutSelectionsAtom`, `useApplyThreadModelPick`) with a 1-click `Stock` fallback toggle (re-enable anytime with `Alt+M`).
  - **Horizontal Provider Strip + Inline Row Hover Effort Bars + Smooth Step Sliders**: Replaces the vertical provider rail and side effort column with a horizontal scrollable provider icon strip (Favorites ★ + all enabled providers), instant cross-provider search, inline rising effort bars on model row hover/highlight for 1-click `(provider, model, effort)` selection, a cool-to-warm `CustomStepSlider` for reasoning effort, a color-coded Permissions `CustomStepSlider` with hover preview, and compact scrollable footer chips/menus for Fast/Speed, Ultracode, Cyber, and extra ACP provider options.
  - **All-Provider Compatibility**: Works dynamically across Codex (`reasoningEffort` including `Persistent`, `serviceTier`, `cyberAccessProgram`), Claude (`effort`, `fastMode`, `ultracode`, `Ultrathink:` lock), Antigravity (`thought_level`), OpenCode (`variant`), Pi (`thinking`), fx (`effort`), Kiro, Mistral Vibe (`thinking` + `mode`), Perch (`effort` + `mode`/`persona`/`subagent`/`chat`), and Amp (`reasoning-effort` + `execution-environment`/`permission`).
  - **Advisory Council & Agent Swarm Integration (`CouncilLaunchModal.tsx`, `SwarmLaunchModal.tsx`, `councilEngine.ts`)**: Replaced the raw Provider / Model / Effort `<select>` dropdowns in Advisory Council seat rows and Agent Swarm Orchestrator, Verifier, and Worker Lane rows (including remote linked machines) with `CustomModelPickerButton`, sharing live favorites, inline hover effort bars, effort sliders, and extra provider options.
  - **Favorites Subagent Presets, Aliases & 1-Click Quick-Add (`CustomModelPicker.tsx`, `CustomComposerModelPicker.tsx`, `workspaceStore.ts`)**: Added 1-indexed `#N` badges (matching `~/.t3/userdata/settings.json`), inline `@alias` tags, automatic saved effort/option presets per favorite, a `Select` + `Insert for subagents` / `Copy` action strip inside the `★ Favorites` tab (formatting exact `delegate_task` `{ providerInstanceId, model, options }` snippets straight into the composer), and `★ From Favorites` quick-add menus in Advisory Council (`+ Add Advisor`) and Agent Swarm (`+ Add Lane`).

## 2026-12-15

### Added

- **Multi-Provider, Cross-Machine Agent Swarm View (`swarmEngine.ts`, `SwarmLaunchModal.tsx`, `CustomSwarmView.tsx`, `Alt+S`)**:
  - **2-Stage Planning → Executing → Verifying Lifecycle**: Every Swarm starts in conversational **Planning** mode with a delegate-only Orchestrator (`full-access`/`default` with Delegate-Only Charter) where read-only research workers can fan out across all enabled lanes (including `Read-Only`-tagged lanes such as `lucky-fox`), then unlocks parallel implementation (`worktree` + remote Git branch handoff rule) on **Approve & Execute** and routes finished diffs/tests to a dedicated pinned **`@verifier`** role.
  - **Cross-Swarm & Cross-Machine Concurrency Accounting**: Tracks live active slots across _all_ active swarms (ignoring unrelated normal T3 threads) with customizable per-swarm cap (`4 / 6 / 8`, `1–8`), shared cross-swarm per-lane `(provider + model)` caps (default `2`, customizable `1–8`, with optional per-lane `Separate acct` scope), round-robin lane rotation, live `[SWARM_POOL_LEDGER]` injection on every Orchestrator turn, quota-aware auto-scale/auto-skip (`SubscriptionQuotas`: skip locked `<10%`, soft-throttle `low`/`overPace` to `1`), and automatic `OFFLINE · SKIP` failover for disconnected remote peers.
  - **Zero-Hardcoding Multi-Machine Presets & Navigation**: Dynamically discovers live providers, models, effort descriptors, and projects across all connected machines (`environmentPresentations.providersByEnvironmentAtom`), with saved Swarm Presets synced via `:3774`, Top **Swarm Switcher Strip** + **`All Swarms` Overview Grid** + **`Fleet Pool`** cross-swarm popover, 4-tab Companion Deck (**Pool & Slots**, **Workers**, **Board**, **Graph**), Mobile `Orchestrator | Deck` toggle, collapsible Sidebar **Swarms** section, Bottom Status Bar Swarms badge, and `Group Space` / `Fleet Canvas` / `Alt+G` launch entry points.
- **Multi-Model Advisory Council View (`councilEngine.ts`, `CouncilLaunchModal.tsx`, `CustomCouncilView.tsx`, `Alt+K`)**:
  - **Unified Chronological Group-Chat Timeline**: Single-window council surface backed by real top-level T3 threads (one per seat) with live token-by-token streaming via native `<ChatMarkdown />`, color/provider badges, collapsible live sub-agent pills (`lineage.parentThreadId`), inline pending approvals (`NeedsYouCard`), and 1-click escape hatch to any seat's raw T3 thread.
  - **Autonomous Deliberation with Chairman Verdict (`CouncilAutoRunner`)**: Dispatches independent **Opening Takes** in parallel → runs **Cross-Critique Round 1** sharing peer responses + sibling `<t3_context>` thread links → automatically runs **Cross-Critique Round 2** only if conflict remains (`COUNCIL_STATUS: CONFLICT`, capped at configurable `maxCritiqueRounds`, default `2`) → hands the full deliberation record to the dedicated **Chairman** seat for an **Evidence-Backed Verdict** (with **Pause/Resume**, **Chairman Now**, **Stop**, and `@handle` direct addressing). Advances automatically in the background even when browsing other views.
  - **Delegation-Only Charters for Advisors & Chairman**: Keeps backing seats in `full-access` / `default` mode (respecting T3's `delegatedTaskModes` permission ceiling) while enforcing a delegation-only charter for both Advisors and the Chairman so exploration and verification happen through sub-agents (`delegate_task` to Mistral Vibe / DeepSeek Flash 4.1 / `1017` / OpenCode / Amp / Pi / InstaBox) and `t3_thread_read`.
  - **Dynamic Zero-Hardcoding Roster & Preset Editor**: Dynamically discovers live providers, models, and reasoning/effort descriptors (`thought_level`, `effort`, `reasoningEffort`) from `serverEnvironment.providersValueAtom`, allowing adding/removing Advisor seats, toggling/swapping the Chairman model, customizing charters, and saving/updating/deleting presets (synced Desktop ↔ Mobile via `:3774`).
  - **Native Entry Points & Clean Sidebar Integration**: Launch from Sidebar **Council** button, Fleet Canvas `+ New` menu, Group Space header, `Alt+G` Group Context Picker (with Group + active threads + group note pre-attached), or `Alt+K`; collapses backing council threads out of the regular sidebar list under a dedicated collapsible **Councils** section while keeping the strict **1-file upstream diff** (`AppSidebarLayout.tsx`).
- **Fleet Canvas Mobile UI Overhaul (`CanvasMobileUI.tsx`, `CustomCanvasView.tsx`, `CanvasOverlays.tsx`, `CanvasPanels.tsx`, `canvasLayout.ts`)**:
  - **Native Multi-Touch Gestures**: Added `touch-none` stage handling and pure `applyCanvasPinchCamera` math (`canvasLayout.ts`) for smooth two-finger pinch-to-zoom + simultaneous two-finger pan with jump-free `2 → 1` finger handoff, double-tap background Fit/100% toggle, and `420ms` long-press haptic context sheets. Single-finger touch swipes pan smoothly even over thread cards and district frames (preventing accidental card/frame dragging), with an opt-in **Touch Drag Cards & Districts** toggle in the `⋯` Tools sheet.
  - **Compact 2-Row Mobile Header & Bottom Sheets**: Replaced the multi-row wrapped desktop toolbar on `< 768px` with a compact 2-row header cleared past T3's global top-left `SidebarTrigger` (`Map | List` toggle, expandable inline Search, Filters, `+ New`, `⋯` Tools + horizontally scrollable quick-preset rail). All popovers and menus (Filters, Arrange, New Thread, Machines, Usage/Quotas, Create, Tools, District Atlas, Off-Canvas Shelf, `+` Spoke, and full-parity Card/Frame/Canvas Context Menus) render as safe-area-aware `CanvasBottomSheet` drawers without off-screen clipping.
  - **1-Tap `Map | List` Mobile District Outline Companion View (`CanvasMobileOutlineView`)**: Live-synced collapsible district stack with inline approvals, attached terminal/preview/note/panel badges, `⋯` actions, and 1-tap **Locate on map** buttons.
  - **Adaptive Mobile Islands, Priority Auto-Focus & Swipeable Island Pager**: Mobile auto-focuses the highest-priority district (`needs-input → working → most recent`) at readable width-fitted scale instead of zoomed-out overview, lays out cards in adaptive `1 / 2 / 3`-column grids (`1–4` → 1 col, `5–10` → 2 cols, `11+` → 3 cols) to prevent narrow vertical skyscrapers on large groups, and adds a swipeable bottom Island Pager (`‹ District N/M ›`) plus crisp horizontal flick hopping between islands with smooth cubic ease-out camera gliding.
  - **3-Tier Semantic Zoom & Per-Island Quiet-Thread Folding**: Keeps every thread card visible, tappable, and linked at mid-zoom (`35%–65%`) via high-contrast Compact Spatial Cards (left status accent bar + scale-boosted 2-line titles), switches to translucent bird's-eye District Banners below `35%` (cards remain softly visible underneath; tap any island to glide in), and adds a 1-tap **`Fold N quiet`** / **`+N quiet`** toggle on large districts (`>= 7` threads) across both Map and List views.
  - **Reliable Return-to-Canvas Navigation on Mobile (`workspaceStore.ts`, `CustomOuterShell.tsx`, `CustomCanvasView.tsx`)**: Raised full-bleed `100dvh` mobile Quick View to `z-[60]` with safe-area top padding, `[transform:translateZ(0)]` containment for `ChatView`'s internal fixed controls, and always-visible **`← Canvas`** + **`×`** close controls; added a floating **`← Canvas | ×`** return pill whenever a full-screen thread is opened from Canvas.
  - **First-Class `Subscriptions` Canvas Island (`canvasLayout.ts`, `CustomCanvasView.tsx`, `CanvasOverlays.tsx`, `CanvasMobileUI.tsx`)**: Upgraded Subscription Quotas into a dedicated, visible-by-default **`Subscriptions`** district/island on Fleet Canvas (`sys:subscriptions`) that behaves just like any group — selectable in the mobile swipeable Island Pager (`‹ Subscriptions N/M ›`), horizontal flick hopping, District Atlas jump list (with live bottleneck `%` badge), Bird's-Eye Overview tiles, and mobile `List` Outline view, with drag/resize/collision-repulsion in `Islands` mode, inline Refresh & `/usage` controls, and a 1-click **`Canvas island: On / Hidden`** toggle in the `Usage` popover (and canvas context menu).

### Removed

- **Mission Control Board (`MissionControlBoard.tsx`, `Alt+B`)**: Removed the redundant standalone Board overlay, its `CustomTabBar` and bottom status bar buttons, `Alt+B` shortcut, and `missionControlOpen` store state — Fleet Canvas (`Alt+C`) already provides a full **Kanban Columns** arrangement (`Arrange ▾ → Thread arrangement → Kanban Columns`) alongside filters, grouping, and inline approvals. Clicking the bottom status bar's working-count pill now opens Fleet Canvas directly.

## 2026-12-14

### Added

- **GTA-Style Dynamic Districts / Islands & Interactive Bottom-Right Atlas Minimap (`canvasLayout.ts`, `CanvasOverlays.tsx`, `CustomCanvasView.tsx`)**:
  - **Dynamic District Expansion**: Every Group, Project, Machine, Status, or Label frame automatically expands in any direction (left, right, up, down) as threads, Ghostty PTY terminals, dev-server web previews, rich notes, and pinned panels accumulate inside it, shifting interior coordinates cleanly so nothing overflows.
  - **Draggable & Resizable Districts + Collision Repulsion**: Drag any frame header to relocate an entire district across the canvas (persisted per layout mode in `framePositions`), drag the bottom-right corner handle to reserve extra workspace (`frameSizes`), or double-click a header to zoom straight onto that district; `resolveFrameCollisions` smoothly pushes neighboring districts aside with zero overlap. `Shift+F` (and `Tidy district & cards` in the frame context menu) resets custom district positions and sizes cleanly.
  - **`Compact` ↔ `Islands` Map Spread Toggle**: Switch between tight single-screen overview (`Compact`) and spacious gaming-map districts (`Islands`, `220×180px` gaps, richer borders) from either `Arrange ▾` or directly inside the bottom-right Atlas Minimap header — always respecting active filters.
  - **Upgraded Bottom-Right District Atlas Minimap**: Interactive `216×126` radar rendering every district with labels, threads, terminals, web previews, pinned panels, notes, pinned quotas tile, and draggable viewport box — paired with a 1-click `Compact | Islands` switch, `Fit` button, and a collapsible clickable district jump list (`focusFrame`).
- **Always-Visible Subscription Usage Limits — Hybrid (Bottom Bar + Canvas Popover + Pinnable Canvas Tile, `SubscriptionQuotas.tsx`)**:
  - **Global Bottom Status Bar Pills**: Always-visible compact quota pills per provider (`Claude`, `Codex`, `Agy`, etc.) next to `ThreadTokenInspector`, showing the tightest window `%` with micro-bar and severity tinting (`locked` red, `low`/`overPace` amber, healthy muted); clicking opens a portaled compact Quotas ledger with pace markers, reset countdowns, and manual refresh.
  - **Canvas Toolbar Bottleneck Badge & Compact `Limits` Popover**: Fleet Canvas `Usage` button now shows the live bottleneck `%` + severity color, and its `Limits` tab renders the dense `<CompactSubscriptionQuotas />` component with a 1-click **Pin to Canvas** toggle.
  - **Pinnable Subscription Quotas Live Tile**: Pin a draggable, resizable `Subscription Quotas` widget directly onto Fleet Canvas (persisted in `quotasTile`, also toggleable from empty-canvas right-click).
  - **Bottleneck-First Sorting & Stale-Aware Auto-Refresh**: Ranks `locked → low → overPace → lowest remaining %`, respects `usageLimitsShowUsed`, and quietly refreshes quotas in the background when cached readings are >5 minutes old (with a shared cross-surface cooldown).
- **Direct Project & Group Creation in Sidebar and Fleet Canvas**:
  - **Add Project**: Wired T3 Code's native multi-machine Add Project picker (`openCommandPalette({ open: "add-project" })`) into the Custom Sidebar top quick-action bar, `Projects` and `Envs` section headers (`+ Project`), Fleet Canvas toolbar (`+ Project`), Canvas `+ New` dropdown (`Add project / repository…`), and empty-canvas right-click menu (`Add project…`).
  - **Create Group on Canvas**: Added `+ Group` in the Fleet Canvas toolbar and `New group…` in the empty-canvas right-click menu (opening the presentation-style icon/color/subgroup modal); newly created empty groups immediately render as drop-ready frames on Canvas (`Drop threads here or click + New`) without cluttering filtered views with older empty groups.
- **Two-Finger Touchpad 2D Panning on Fleet Canvas**: Two-finger trackpad swipes (horizontal, vertical, and diagonal) now smoothly pan the infinite canvas via a native non-passive wheel listener with `overscroll-none` (preventing accidental browser zoom or history swipe navigation), while two-finger pinch-in/pinch-out (`ctrlKey`) and `Ctrl`/`Cmd`+scroll remain zoom-toward-cursor. Scrollable panels inside the canvas (Ghostty PTY terminals, web preview iframes, note textareas, and scrollable drawers/popovers) pass wheel events through naturally.

### Fixed

- **Compact vs. Islands Isolation, District Right-Click Parity & Collapse Chevron (`canvasLayout.ts`, `CustomCanvasView.tsx`, `CanvasOverlays.tsx`)**:
  - **Strict `Compact` Isolation**: `Compact` mode now ignores `Islands` custom `framePositions` and `frameSizes` so it always snaps frames tightly into a legible single-window overview while preserving your saved `Islands` map; dragging or resizing a district while in `Compact` automatically switches into `Islands`.
  - **Full Right-Click Parity Inside Districts**: Right-clicking empty space inside any expanded frame now renders the district actions at the top plus the full normal canvas workspace menu below (`Add sticky note`, `Add web preview`, `Pin Subscription Quotas here`, cascading `Terminal here → Machine → Project / System root`, `New group…`, `Add project…`, `Fit canvas`, `Actual size`).
  - **Dedicated Collapse/Expand Chevron + Draggable Group Name**: Split the frame header's chevron arrow into its own clickable collapse/expand button while making the group icon and title a clean drag handle (double-click to zoom in).
  - **Filtered Atlas Minimap Parity**: Gated empty session groups under narrowing filters and added a mode + `filtered` header above the bottom-right district quick-jump list.
- **Real User/Agent Activity Timing Filter**: Replaced raw `thread.updatedAt` with `resolveThreadActivityMs` (max of `latestUserMessageAt`, `latestUserAuthoredMessageAt`, explicit run `requestedAt`/`startedAt`/`completedAt`, `runtime.activityStartedAt`, `latestVisibleMessage.updatedAt`, and pending agent requests, falling back to `createdAt`) across Sidebar, Fleet Canvas, Feed, Home, and Mission Control. Auto-settlement (after 7 days), manual settle/archive, snooze, and pin metadata mutations no longer resurface old threads into `8h`/`12h`/`24h` time windows; actively working threads always count as active now.
- **Machines popover viewport alignment**: Right-aligned the `Machines` toolbar popover (`right-0`) on Fleet Canvas so it stays cleanly inside the viewport.

## 2026-12-13

### Added

- **Fleet Canvas (`Alt+C`)**: Native infinite pan/zoom workspace canvas with **Groups**, **Projects**, and **Machines** frame modes, draggable pinned card spots per mode, sticky notes, sandboxed web previews, and an off-canvas open-threads shelf.
- **Quick View Native Composer & Hub-and-Spoke Thread Links**: Click any card, `+ New thread` (`n`), frame `+ New`, right-click canvas, or a card's right-edge **`+` spoke handle** (`+`/`b`) to open T3 Code's real native thread/draft composer inline (full agent, model, effort, machine, project, worktree, runtime mode, attachments, skills, `Alt+G` Group Context, plus a Group selector in the Quick View bar). Branching via `+` optionally attaches `<t3_context kind="thread">` and auto-creates a persisted `branch` edge; Connect Mode (`c`) draws synced conceptual links between any two threads.
- **Canvas Keyboard Navigation**: Spatial jump (`←↑↓→` / `hjkl`) with smooth camera centering, `Tab` / `Shift+Tab` cycling across linked neighbors, `g` Vimium-style `1`–`9`/`a`–`z` jump hints, `Enter` Quick View, `o` full thread, `/` search & jump, `f`/`0`/`-`/`=` zoom & fit.
- **Full Sidebar Filter Parity on Canvas**: Collapsible filter drawer with multi-select Envs, Projects, hierarchical Groups (+ `Ungrouped`), Labels, Statuses (`Working`, `Idle`, `Settled`, `Archived`), flexible **`Last` vs `Older than`** + custom **`hrs…`** time filter, synced Saved Canvas Lenses, and 1-click **`Sync sidebar`** mirror toggle.
- **Full Sidebar Right-Click Menu Parity on Canvas Cards**: Preserves Canvas & hub-and-spoke actions at the top and adds `Open in Tab`, `Pop out`, `Pin/Unpin`, `Settle/Unsettle`, `Snooze`, inline **Move to group** & **Labels**, `Rename`, `Regenerate title`, `Mark unread`, `Move to project`, `Continue on another machine`, `Disable auto-settle`, `Copy ID/link`, `Archive`, and `Delete`.
- **Spatial Multi-Select, Cross-Frame Drag & Drop, and Presentation-Style Group Assembly**: Box-select multiple cards with mouse (`Select` tool `s` or `Shift+drag`) or `Ctrl/Cmd+click`; drag single or multi-selected cards across Group/Project/Machine frames (live drop highlight) or into the floating **`+ Drop here to assemble a new Group`** zone; assemble or customize Groups with 10 colors, 16 Lucide icons, and optional parent subgroup (`Ctrl+G`, right-click selection, or floating action bar), plus 1-click **Interlink (hub & spoke)** across selected cards. Custom group icons render in both Canvas frames and the Sidebar.
- **Fleet Canvas Power Polish (`CanvasOverlays.tsx`)**:
  - **Live Machine Headroom & In-Canvas Usage**: `Machines` popover now shows live per-machine CPU %, RAM used/total, Disk free, and host pressure badges; new compact `Usage` toolbar popover displays pooled provider quotas (`Limits` via native `UsageLimitsSection`) and `24h`/`7d`/`30d` token & cost `Activity` without leaving Canvas.
  - **Inline 1-Click Approvals & Off-Canvas Shelf Previews**: Cards awaiting input mount an inline Approve / Decline (or single-question answer) action strip directly on the card; hovering an off-canvas bottom-shelf chip reveals a floating preview with the latest message snippet + quick `Pin to canvas` / `Quick View`.
  - **Figma-Grade Ergonomics & Dynamic Arrangements**: Hold `Space` + drag pans from anywhere (even in `Select` tool), auto-hiding corner **Minimap** (`m` to toggle, click/drag to jump viewport), **`Tidy layout`** (`Shift+F`, zoom bar button, and frame right-click menu), **Snap-to-Alignment + Collision-Free Framing** (magnetic magenta alignment guides while dragging, `22px` dot-grid snap, hold `Alt` to bypass, frame-relative pinned spots that auto-expand frames and never overlap siblings or neighboring groups), and a new **`Arrange ▾`** toolbar dropdown combining **Group by** (`Groups`, `Projects`, `Machines`, `Status`, `Labels`, `Flat`), **Arrangement** (`Auto Tree+Grid`, `Kanban Columns`, `Compact Grid`, `Hub & Spoke Radial`, `Timeline`), and **Sort** (`Recent`, `Priority`, `A–Z`).
  - **Full `Lxvi101/t3-grid` Parity + Unified Canvas Linkages (`CanvasPanels.tsx`)**:
    - **Real Interactive PTY Terminals on Canvas**: Spawn live Ghostty shells from empty-canvas right-click (**`Terminal → Machine → Project / System root`**) or right next to any thread (**`Terminal here`** via card hover bar, right-click, or `+` spoke menu) in that thread's exact folder/worktree — with dark/light toggle, expand modal, detach-on-exit (keeps shell alive in T3), and `End terminal`.
    - **Tethered Per-Thread Floating & Pinnable Panels**: Every card surfaces quick-action icons, right-click actions, and `+` spoke actions to open & pin **Session Output** (live `$ command`, stdout, `∆ file changes`, assistant messages), **Git Changes**, **Per-Thread Web Preview** (remembered URL per thread), **Rich Notes** (interactive **`+ Checklist`** tasks + paste/drop/upload **screenshots** resized to ≤1400px, with an amber dot indicator on cards), and live **Browser Tab / Device Viewers** (`ServerBrowserSurface` & `DeviceStreamView`). All attached panels draw dashed tether edges back to their owning thread card, follow it across drags/arrangements, hide cleanly when filtered/collapsed, and participate in Figma snap-to-alignment guides.
    - **Card Polish, Shelf Drag & Opt-in GPU Monitor**: Per-card **`Context %`** window badge (top 16 active/focused threads), bottom-right **card resize handles** (auto-expanding frames with zero collisions, reset on `Shift+F` Tidy), **drag-from-shelf onto canvas**, empty-canvas **`Actual size (0)`**, and an opt-in **`Monitor GPU`** toggle per host inside `Machines` (`nvidia-smi` / DRM / `ioreg`).
  - **Resizable Notes/Previews & Floating Git Diff Popover**: Bottom-right corner resize handles on Sticky Notes and Web Previews (with iframe pointer shielding while resizing/dragging), plus a right-click / hover **`Git changes / diff`** floating (and pinnable) popover on thread cards showing branch, ahead/behind, PR link, and working-tree changed files (`+ins`/`-del`).

### Fixed

- **Escape interrupt leak**: Capture-phase `stopImmediatePropagation()` on `Escape` inside Canvas and custom surfaces prevents `Escape` from leaking through to T3 Code's global `thread.stop` keybinding.
- **Global `Alt+C` / `Alt+H` / `Alt+F` / `Alt+G` shortcuts**: Now work reliably even when the chat composer is focused (skipped only inside `.xterm`), and plain left-click on Canvas cards cleanly pops out Quick View without pointer-capture interference from drag-and-drop.
- **Toolbar popovers behind Filters drawer**: Raised the Canvas toolbar `<header>` stacking context (`z-30`) above the open Filters drawer (`z-20`) with mutual popover dismissal and scroll safety so `Arrange`, `New thread`, `Machines`, and `Usage` always float cleanly above open filters.
- **CI Auto-Rebase resilience**: `.github/workflows/custom-frontend.yml` still builds and publishes `custom-frontend-latest` even if upstream modifies `.github/workflows/*` files that `GITHUB_TOKEN` cannot push back.

## 2026-12-10

### Added

- **1-level Subgroups (`parentGroupId`)**: Nest subgroups inside any parent group (e.g., `WyrdWerk Ops` → `Executor Ops`, `Automations` → `OmaFeed Digest` / `Social Radar` / `Bifrost & System Ops`). Supports drag-and-drop reordering and moving subgroups across parents, Up/Down sibling buttons, 1-click promote to top-level (or reparent) from each group's Notes/Settings drawer, hierarchical `↳ Subgroup` dropdowns, and automatic parent-group filter rollup.
- **Auto-routing rules per group (`autoMatchPatterns`)**: Any group can specify comma-separated title patterns (or `/regex/`) inside its group notes drawer so new recurring/automation threads (e.g., `OmaFeed Daily Digest`, `Social Shareability Radar`, `Daily Bifrost Catalog Ops`, `Laptop Storage & Unused App Audit`) automatically land in `Automations` (collapsed by default) without cluttering `Ungrouped`.
- **Multi-select dropdown filters**: Reusable portaled `MultiSelectDropdown` for **Environments**, **Projects**, **Groups**, and **Labels** in both the Sidebar Filter panel (2×2 grid) and Mission Control / Kanban Board, with full Saved Lens persistence and legacy single-select migration.
- **`Last` vs `Older than` time filter + custom hours input**: Added `Last | Older than` direction toggle alongside `Any / 1h / 6h / 24h / 7d` presets and an inline `hrs…` input (supports bare hours like `3`, `72`, or units like `30m`, `3d`).
- **Multi-Select mode & Bulk Action Bar**: Toggle Select mode in the sidebar (`Esc` to exit) to check multiple threads and bulk Move to group, Add label, Pin/Unpin, Settle, or Archive.
- **Filter-based `Settle N` / `Archive N` sweeps**: Shared `BulkActionConfirmModal` in both Sidebar and Kanban Board — includes offline threads, unconditionally protects pinned / working / needs-approval / parents-with-working-children threads, supports per-thread unchecking, and runs in batches of 5.
- **Group reordering**: Persisted drag-and-drop reordering on group headers plus hover Move Up / Move Down buttons.
- **Documentation & automated release notes**: Added `CUSTOM_FRONTEND.md`, `CUSTOM_FRONTEND_CHANGELOG.md`, top-level `README.md` callout, and automated changelog inclusion in `custom-frontend-latest` GitHub Releases.

### Changed & Fixed

- **Composer bottom clipping**: Constrained `<SidebarInset>` (`h-dvh`) inside the custom flex shell in `AppSidebarLayout.tsx` so the composer and model picker are never clipped by the bottom status bar.
- **Deliberate Tab Bar**: Stopped auto-tabbing every clicked thread; open tabs deliberately via `+ Pin tab`, `Ctrl+Click` / middle-click, hover tab icon, or right-click **Open in Tab**.
- **Local delegated child thread nesting**: Fixed `nativeParentKey` to read `lineage.parentThreadId` (in addition to `delegatedFrom` and `forkedFrom`), nested working children under working parents, kept nested children inside their parent's group (never dumped into `Ungrouped`), and inherited parent group/labels.
- **True Zen Mode**: Now hides left sidebar, right panel, right details card, bottom terminal, top tab bar, and bottom status bar, and restores pre-Zen panel state on exit (also fixed initial-mount sidebar force-open).
- **Header & overlay collisions**: Added `--workspace-topbar-height` / `--workspace-gutter-start` / `--workspace-gutter-end` clearance for top-left `[|<]` and top-right panel icons; portaled right-click context menu, modals, dropdowns, and `MissionControlBoard` to `document.body` (`z-[9990]`–`z-[9999]`, `[-webkit-app-region:no-drag]`) so nothing blocks clicks or renders on top.
- **Light-mode contrast & visual separation**: Added tinted group header bars with 3px left accent borders and container framing; switched label badges to saturated darker fills with crisp white text.
- **Environment & Saved Lenses strips**: Pinned primary local environment first, added horizontal mouse-wheel scrolling, dropped broken demo-coupled `Omarchy` preset, and added direct `×` delete buttons on lens chips.
- **Electron compatibility**: Wired `+ New` / `+ Child` to native `useHandleNewThread()` (replacing invalid `/new` route) and replaced unsupported `window.prompt()` calls (Rename thread & Import JSON) with in-app modals.
- **Sidebar quick Archive & scrollable context menu**: Added a hover Archive icon button directly on each sidebar thread row, and constrained right-click menu `maxHeight` to `calc(100vh - top - 12px)` with `overscroll-contain` so menus on lower threads never clip off-screen and always scroll cleanly.
- **Token Telemetry popover**: Merged `providerTurns` fallback when `contextUsage` only reports context window, and replaced empty `—` tables with a compact notice when a provider does not emit detailed token breakdowns.
- **Multi-select Status filter**: Toggle any combination of `Working`, `Idle`, `Settled`, and `Archived` simultaneously (`All` resets).

## Initial Release

- Added custom workspace shell (`CustomSidebarShell`, `CustomTabBar`, `CustomOuterShell`, `MissionControlBoard`, `ThreadTokenInspector`, `workspaceStore`, `useCustomThreadsData`) and automated GitHub Actions build/rebase/release workflow (`.github/workflows/custom-frontend.yml`).
