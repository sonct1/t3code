# Custom Frontend Changelog

All notable UI changes in `thelaggingway/t3code` (`custom-frontend` branch).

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
  - **Figma-Grade Ergonomics**: Hold `Space` + drag pans from anywhere (even in `Select` tool), auto-hiding corner **Minimap** (`m` to toggle, click/drag to jump viewport), and **`Tidy layout`** (`Shift+F`, zoom bar button, and frame right-click menu) to snap loose cards cleanly back into frame alignment.
  - **Resizable Notes/Previews & Floating Git Diff Popover**: Bottom-right corner resize handles on Sticky Notes and Web Previews (with iframe pointer shielding while resizing/dragging), plus a right-click / hover **`Git changes / diff`** floating (and pinnable) popover on thread cards showing branch, ahead/behind, PR link, and working-tree changed files (`+ins`/`-del`).

### Fixed
- **Escape interrupt leak**: Capture-phase `stopImmediatePropagation()` on `Escape` inside Canvas and custom surfaces prevents `Escape` from leaking through to T3 Code's global `thread.stop` keybinding.
- **Global `Alt+C` / `Alt+H` / `Alt+F` / `Alt+G` shortcuts**: Now work reliably even when the chat composer is focused (skipped only inside `.xterm`), and plain left-click on Canvas cards cleanly pops out Quick View without pointer-capture interference from drag-and-drop.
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
