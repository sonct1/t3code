# T3 Code — Custom Frontend Fork

This fork (`thelaggingway/t3code`, branch `custom-frontend`) adds an optional, **frontend-only** power-user UI layer on top of upstream [`pingdotgg/t3code`](https://github.com/pingdotgg/t3code).

- **Frontend-only guarantee**: No changes to `apps/desktop`, `apps/server`, or `packages/*`. Upstream files touched are kept minimal (`apps/web/src/components/AppSidebarLayout.tsx` + new files under `apps/web/src/custom/` + `.github/workflows/custom-frontend.yml`).
- **Auto-rebased nightly**: GitHub Actions automatically rebases `custom-frontend` onto the latest upstream `v*-nightly.*` tag every 6 hours, runs typecheck + static build (`T3CODE_WEB_SOURCEMAP=0`), and publishes verified tarballs to the [`custom-frontend-latest`](https://github.com/thelaggingway/t3code/releases/tag/custom-frontend-latest) release.
- **1-click rollback**: At any time, use **View → Restore Bundled Frontend** in T3 Code Desktop (or switch the sidebar to **Stock** mode) to return immediately to stock T3 Code.

See [`CUSTOM_FRONTEND_CHANGELOG.md`](./CUSTOM_FRONTEND_CHANGELOG.md) for the full release history.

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
- **Flexible Time Filter**: Toggle **`Last`** vs **`Older than`** with quick presets (`Any`, `1h`, `6h`, `24h`, `7d`) plus an inline **`hrs…`** custom duration box (accepts bare hours like `3`, `72`, or units like `30m`, `3d`).
- **Saved Lenses**: Save any filter combination as a 1-click preset chip (with instant `×` delete).

### Multi-Select & Bulk Cleanup Sweeps
- **Select Mode**: Click the checkbox icon in the sidebar header (`Esc` to exit) to select multiple threads and bulk **Move to group**, **Add label**, **Pin/Unpin**, **Settle**, or **Archive**.
- **Filter Sweeps (`Settle N` / `Archive N`)**: Available in both the Sidebar filter bar and Mission Control Board — opens a confirmation checklist modal (runs in batches of 5) and unconditionally protects **pinned**, **working**, **needs-approval**, and **parents of working children** threads.

### Deliberate Tab Bar, Mission Control Board, True Zen Mode & Telemetry
- **Deliberate Tab Bar (`CustomTabBar`)**: Regular sidebar clicks navigate normally without cluttering the bar. Open tabs deliberately via **`+ Pin tab`**, `Ctrl+Click` / middle-click on a thread, hover tab icon, or right-click **Open in Tab**.
- **Mission Control / Kanban Board (`Alt+B`)**: Cross-environment 4-column board (*Needs Approval*, *Working*, *Idle / Ready*, *Settled*) with full filter parity and bulk sweep controls.
- **True Zen Mode (`Alt+Z`)**: Hides left sidebar, right panel, right details card, bottom terminal, top tab bar, and bottom status bar — leaving only the chat window + a floating **Exit Zen** pill, and restoring your exact pre-Zen panel layout on exit.
- **Per-Thread Token Telemetry**: Compact context window + thread/turn breakdown popover in the bottom status bar.

### Keyboard Shortcuts
| Shortcut | Action |
|---|---|
| `Alt+B` | Toggle Mission Control / Kanban Board |
| `Alt+Z` | Toggle True Zen Mode |
| `Alt+N` | Jump to next thread waiting for approval/input |
| `Alt+W` | Close active pinned tab |
| `Alt+[` / `Alt+]` | Cycle pinned tabs |
| `Alt+1`..`9` | Toggle group filter #1..9 |
| `Alt+0` | Reset all filters |
| `Esc` | Close modal / exit Select mode |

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
