export interface PromptTemplate {
  readonly id: string;
  /** Slash command name without leading slash, e.g. "review" -> /review */
  readonly name: string;
  /** Optional short display description shown in completion & toolbox */
  readonly description: string;
  /** Optional argument hint, e.g. "[focus]" or "<file> [focus]" */
  readonly argumentHint?: string;
  /** Tags for filtering in the toolbox */
  readonly tags: readonly string[];
  /** Optional accent color hex for badge/tag tint */
  readonly color?: string;
  /** Markdown template body supporting Pi $1, $@, $ARGUMENTS, ${1:-default}, ${@:N:L} */
  readonly body: string;
  /** True for built-in preset templates */
  readonly isPreset?: boolean;
  readonly updatedAt?: number;
}

export const PROMPT_TEMPLATE_COLORS = [
  "#38bdf8",
  "#a78bfa",
  "#34d399",
  "#fbbf24",
  "#fb7185",
  "#f97316",
  "#94a3b8",
] as const;

export const PRESET_PROMPT_TEMPLATES: readonly PromptTemplate[] = [
  {
    id: "preset:review",
    name: "review",
    description: "Review staged git changes",
    argumentHint: "[focus]",
    tags: ["git", "review"],
    color: "#38bdf8",
    isPreset: true,
    body: "Review the staged git changes. Focus on ${1:-correctness, security, and error handling}.\n\nList concrete issues with file paths and line numbers, ordered by severity.",
  },
  {
    id: "preset:fix",
    name: "fix",
    description: "Diagnose and fix a bug with minimal diff",
    argumentHint: "<issue> [scope]",
    tags: ["debug", "code"],
    color: "#fb7185",
    isPreset: true,
    body: "Investigate and fix the following issue: ${1:-describe the bug}.\n${2:+Scope / hint: $2\n}\n1. Find the root cause first.\n2. Apply the minimal, clean fix.\n3. Add or run a verification test to confirm the fix.",
  },
  {
    id: "preset:explain",
    name: "explain",
    description: "Explain code, architecture, or a concept clearly",
    argumentHint: "<target> [depth]",
    tags: ["learn", "code"],
    color: "#a78bfa",
    isPreset: true,
    body: "Explain ${1:-this code} clearly and concisely.\nDepth: ${2:-overview + key data flow and edge cases}.\nCite exact file paths and line numbers where relevant.",
  },
  {
    id: "preset:refactor",
    name: "refactor",
    description: "Refactor code without changing external behavior",
    argumentHint: "<target> [goal]",
    tags: ["code", "cleanup"],
    color: "#34d399",
    isPreset: true,
    body: "Refactor ${1:-the target module} to improve ${2:-readability, modularity, and maintainability}.\n\nConstraints:\n- Preserve existing external behavior and public types.\n- Keep the diff focused and run existing tests after changes.",
  },
  {
    id: "preset:tests",
    name: "tests",
    description: "Write thorough unit/integration tests",
    argumentHint: "<target> [edge-cases]",
    tags: ["test", "code"],
    color: "#fbbf24",
    isPreset: true,
    body: "Write comprehensive tests for ${1:-the recent changes}.\nPay special attention to ${2:-boundary conditions, error paths, and regressions}.\nRun the test suite and ensure all tests pass.",
  },
  {
    id: "preset:plan",
    name: "plan",
    description: "Draft a step-by-step implementation plan before coding",
    argumentHint: "<feature>",
    tags: ["plan", "architecture"],
    color: "#38bdf8",
    isPreset: true,
    body: "Before writing any code, create a concise implementation plan for: ${@:-the requested feature}.\n\nInclude:\n1. Files to inspect and modify\n2. Key design trade-offs or risks\n3. Verification steps",
  },
  {
    id: "preset:security",
    name: "security",
    description: "Audit code for security vulnerabilities & data leaks",
    argumentHint: "[target]",
    tags: ["security", "review"],
    color: "#fb7185",
    isPreset: true,
    body: "Perform a security audit of ${1:-the current changes / workspace}.\n\nCheck for:\n- Injection (command, SQL, XSS, path traversal)\n- Auth / permission bypasses\n- Secret exposure or unintended outbound network calls\n- Unsafe dependency or supply-chain risks",
  },
  {
    id: "preset:commit",
    name: "commit",
    description: "Draft a conventional commit message for current changes",
    argumentHint: "[scope]",
    tags: ["git"],
    color: "#34d399",
    isPreset: true,
    body: "Inspect `git diff --staged` (or `git diff` if nothing is staged) and write a concise Conventional Commit message${1:+ with scope ($1)}.\n\nInclude a short subject line and brief bullet points for non-obvious changes.",
  },
  {
    id: "preset:pr",
    name: "pr",
    description: "Generate a clean PR title and description",
    argumentHint: "[base-branch]",
    tags: ["git", "writing"],
    color: "#f97316",
    isPreset: true,
    body: "Compare the current branch against ${1:-main} and draft a Pull Request title and description:\n\n- **Summary**: What changed and why\n- **Key changes**: Concise bullet list\n- **Testing**: How it was verified",
  },
  {
    id: "preset:summarize",
    name: "summarize",
    description: "Summarize a thread, diff, or document into action items",
    argumentHint: "[audience]",
    tags: ["writing"],
    color: "#94a3b8",
    isPreset: true,
    body: "Summarize the current context for ${1:-a quick engineering handoff}.\n\nKeep it concise: key decisions, current status, open questions, and next steps.",
  },
];

/** Sanitize a command name into a clean trigger slug (lowercase, letters/digits/-/_/.). */
export function sanitizeTemplateName(raw: string): string {
  return raw
    .trim()
    .replace(/^[:/]+/, "")
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9._-]/g, "");
}

/**
 * Shell-like argument tokenizer matching Pi Prompt Templates specification:
 * - Double or single quote starts quoting ONLY at the start of an argument
 *   (so apostrophes inside words like `doesn't` stay literal).
 * - Inside a quoted argument, backslash before the SAME quote character keeps it literal;
 *   other backslashes are kept as typed.
 * - An unclosed quote is kept as literal text.
 */
export function parseTemplateArgs(input: string): string[] {
  const args: string[] = [];
  const len = input.length;
  let i = 0;

  while (i < len) {
    while (i < len && /\s/.test(input[i]!)) i++;
    if (i >= len) break;

    const ch = input[i]!;
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      let buf = "";
      let closed = false;
      while (j < len) {
        const c = input[j]!;
        if (c === "\\" && j + 1 < len && input[j + 1] === quote) {
          buf += quote;
          j += 2;
          continue;
        }
        if (c === quote) {
          closed = true;
          j++;
          break;
        }
        buf += c;
        j++;
      }
      if (closed) {
        // Consume any immediately trailing non-whitespace characters attached after closing quote
        while (j < len && !/\s/.test(input[j]!)) {
          buf += input[j]!;
          j++;
        }
        args.push(buf);
        i = j;
      } else {
        // Unclosed quote: keep quote and remaining token literally until next whitespace
        let literal = "";
        while (i < len && !/\s/.test(input[i]!)) {
          literal += input[i]!;
          i++;
        }
        args.push(literal);
      }
    } else {
      let token = "";
      while (i < len && !/\s/.test(input[i]!)) {
        token += input[i]!;
        i++;
      }
      args.push(token);
    }
  }

  return args;
}

/**
 * Check whether a template body contains any Pi argument placeholders.
 */
export function templateHasPlaceholders(body: string): boolean {
  return /\$(?:ARGUMENTS|@|\d+|\{(?:\d+|@)(?::[-+][^}]*|:\d+(?::\d+)?)?\})/.test(body);
}

/**
 * Expand a Pi Prompt Template body using raw argument text.
 * Supports:
 * - `$1`, `$2`, ... (1-indexed positional argument)
 * - `$@` and `$ARGUMENTS` (all arguments joined by space)
 * - `${1:-default}` (positional argument or default if empty/missing)
 * - `${1:+alt}` (alternate text if positional argument is non-empty; supports nested `$N` inside `alt`)
 * - `${@:-default}` (all arguments or default if empty)
 * - `${@:N}` (arguments starting at 1-indexed position N)
 * - `${@:N:L}` (L arguments starting at 1-indexed position N)
 * Also strips `{{cursor}}` markers (dsh-prompt convention).
 */
export function expandPromptTemplate(body: string, rawArgs: string): string {
  const args = parseTemplateArgs(rawArgs);
  const allArgs = args.join(" ");

  const resolvePositional = (index1: number): string => {
    if (index1 < 1) return "";
    return args[index1 - 1] ?? "";
  };

  // Single-pass replacement so user-supplied argument values containing `$1` aren't re-expanded.
  const expanded = body.replace(
    /\$\{(@|\d+)(?::([+-])([^}]*)|:(\d+)(?::(\d+))?)?\}|\$ARGUMENTS|\$@|\$(\d+)/g,
    (
      match,
      bracedTarget: string | undefined,
      bracedOp: string | undefined,
      bracedFallback: string | undefined,
      sliceStart: string | undefined,
      sliceLen: string | undefined,
      simpleNum: string | undefined,
    ) => {
      if (match === "$ARGUMENTS" || match === "$@") {
        return allArgs;
      }
      if (simpleNum !== undefined) {
        return resolvePositional(Number(simpleNum));
      }
      if (bracedTarget !== undefined) {
        if (bracedTarget === "@") {
          if (sliceStart !== undefined) {
            const startIdx = Math.max(0, Number(sliceStart) - 1);
            if (sliceLen !== undefined) {
              const count = Math.max(0, Number(sliceLen));
              return args.slice(startIdx, startIdx + count).join(" ");
            }
            return args.slice(startIdx).join(" ");
          }
          if (bracedOp === "-") {
            return allArgs.length > 0 ? allArgs : (bracedFallback ?? "");
          }
          if (bracedOp === "+") {
            return allArgs.length > 0 ? (bracedFallback ?? "") : "";
          }
          return allArgs;
        }
        const posVal = resolvePositional(Number(bracedTarget));
        if (bracedOp === "-") {
          return posVal.length > 0 ? posVal : (bracedFallback ?? "");
        }
        if (bracedOp === "+") {
          if (posVal.length === 0) return "";
          return (bracedFallback ?? "").replace(/\$(\d+)/g, (_, n: string) =>
            resolvePositional(Number(n)),
          );
        }
        return posVal;
      }
      return match;
    },
  );

  return expanded.replace(/\{\{cursor\}\}/g, "");
}

/** Derive a fallback description from the first non-empty line of the body (Pi spec). */
export function deriveTemplateDescription(body: string): string {
  for (const line of body.split(/\r?\n/)) {
    const trimmed = line.trim().replace(/^#+\s*/, "");
    if (trimmed) {
      return trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed;
    }
  }
  return "Custom prompt template";
}

/**
 * Parse a Pi-compatible Markdown prompt template file (with optional YAML frontmatter).
 * Example:
 * ```md
 * ---
 * description: Review staged git changes
 * argument-hint: "[focus]"
 * tags: [git, review]
 * ---
 * Review the staged changes. Focus on ${1:-correctness}.
 * ```
 */
export function parseMarkdownTemplate(filename: string, rawContent: string): PromptTemplate {
  const baseName = filename.replace(/^.*[/\\]/, "").replace(/\.md$/i, "");
  const name = sanitizeTemplateName(baseName) || "template";

  let body = rawContent;
  let description = "";
  let argumentHint: string | undefined;
  let tags: string[] = [];
  let color: string | undefined;

  const fmMatch = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(rawContent);
  if (fmMatch) {
    const fmBlock = fmMatch[1] ?? "";
    body = fmMatch[2] ?? "";
    for (const rawLine of fmBlock.split(/\r?\n/)) {
      const colonIdx = rawLine.indexOf(":");
      if (colonIdx <= 0) continue;
      const key = rawLine.slice(0, colonIdx).trim().toLowerCase();
      let val = rawLine.slice(colonIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (key === "description") {
        description = val;
      } else if (key === "argument-hint" || key === "argumenthint") {
        argumentHint = val || undefined;
      } else if (key === "tags") {
        const cleaned = val.replace(/^\[/, "").replace(/\]$/, "");
        tags = cleaned
          .split(",")
          .map((t) => t.trim().replace(/^["']|["']$/g, ""))
          .filter(Boolean);
      } else if (key === "color") {
        color = val || undefined;
      }
    }
  }

  const trimmedBody = body.replace(/^\r?\n+/, "");
  return {
    id: `tpl:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    description: description || deriveTemplateDescription(trimmedBody),
    ...(argumentHint ? { argumentHint } : {}),
    tags,
    ...(color ? { color } : {}),
    body: trimmedBody,
    updatedAt: Date.now(),
  };
}

/** Serialize a PromptTemplate back to Pi-compatible Markdown with YAML frontmatter. */
export function serializeMarkdownTemplate(template: PromptTemplate): string {
  const lines: string[] = ["---"];
  lines.push(`description: ${JSON.stringify(template.description)}`);
  if (template.argumentHint?.trim()) {
    lines.push(`argument-hint: ${JSON.stringify(template.argumentHint.trim())}`);
  }
  if (template.tags.length > 0) {
    lines.push(`tags: [${template.tags.join(", ")}]`);
  }
  if (template.color) {
    lines.push(`color: ${JSON.stringify(template.color)}`);
  }
  lines.push("---", "", template.body);
  return lines.join("\n");
}
