import type {
  ModelSelection,
  ProviderOptionSelection,
  SelectProviderOptionDescriptor,
  ServerProvider,
  ServerProviderModel,
} from "@t3tools/contracts";

export type CouncilSeatRole = "advisor" | "chairman";

export interface CouncilOptionSelection {
  id: string;
  value: string | boolean;
}

export interface CouncilSeatConfig {
  id: string;
  name: string;
  handle: string;
  role: CouncilSeatRole;
  color: string;
  providerInstanceId: string;
  model: string;
  /** Portable effort hint ("low" | "medium" | "high" | "xhigh" | "max") resolved against live model descriptors. */
  effortHint?: string | undefined;
  /** Explicit provider option overrides chosen in the roster UI. */
  options?: CouncilOptionSelection[] | undefined;
  persona?: string | undefined;
}

export interface CouncilPreset {
  id: string;
  name: string;
  description?: string | undefined;
  seats: CouncilSeatConfig[];
  /** Maximum autonomous cross-critique rounds before the Chairman's final verdict (default 2). */
  maxCritiqueRounds: number;
  chairmanEnabled: boolean;
  preferredSubagents: string;
  advisorCharter: string;
  chairmanCharter: string;
}

export type CouncilPhase =
  | "idle"
  | "opening"
  | "critique_1"
  | "critique_2"
  | "chairman"
  | "done"
  | "paused"
  | "error";

export type CouncilActivePhase = "opening" | "critique_1" | "critique_2" | "chairman";

export type CouncilConvergence = "consensus" | "conflict";

export interface CouncilContextRef {
  environmentId: string;
  threadId: string;
  title: string;
}

export interface CouncilSeatBinding {
  seatId: string;
  name: string;
  handle: string;
  role: CouncilSeatRole;
  color: string;
  providerInstanceId: string;
  model: string;
  effortHint?: string | undefined;
  options?: CouncilOptionSelection[] | undefined;
  persona?: string | undefined;
  threadId: string;
  threadKey: string;
  /** True once `bootstrap.createThread` has been dispatched for this backing thread. */
  created: boolean;
}

export interface CouncilSeatResponse {
  messageId: string;
  text: string;
  completedAtMs: number;
  convergence: CouncilConvergence | null;
}

export interface CouncilCycle {
  id: string;
  userPrompt: string;
  startedAtMs: number;
  phase: CouncilPhase;
  maxCritiqueRounds: number;
  chairmanEnabled: boolean;
  targetSeatIds: string[];
  /** True when user targeted specific `@handle` seat(s) — skips automatic debate loop. */
  directOnly: boolean;
  /** Per-phase list of seatIds already dispatched to prevent duplicate turns. */
  dispatchedByPhase: Partial<Record<CouncilActivePhase, string[]>>;
  /** Exact userMessageId dispatched per phase -> seatId for airtight run correlation. */
  dispatchedMessageIdByPhase?: Partial<Record<CouncilActivePhase, Record<string, string>>> | undefined;
  /** Snapshot of completed assistant responses keyed by seatId -> phase. */
  completedResponses: Record<string, Partial<Record<CouncilActivePhase, CouncilSeatResponse>>>;
  /** Baseline assistant message counts per seat at the time a phase was dispatched. */
  baselineAssistantCountByPhase: Partial<Record<CouncilActivePhase, Record<string, number>>>;
  errorMessage?: string | undefined;
}

export interface CouncilRoom {
  id: string;
  title: string;
  environmentId: string;
  projectId: string;
  projectName: string;
  projectCwd: string | null;
  groupId: string | null;
  presetId: string;
  maxCritiqueRounds: number;
  chairmanEnabled: boolean;
  preferredSubagents: string;
  advisorCharter: string;
  chairmanCharter: string;
  attachedContextRefs: CouncilContextRef[];
  attachedGroupNote?: string | undefined;
  seats: CouncilSeatBinding[];
  cycles: CouncilCycle[];
  activeCycleId: string | null;
  createdAtMs: number;
  updatedAtMs: number;
  archived?: boolean | undefined;
}

export const COUNCIL_SEAT_COLORS = [
  "#0284c7",
  "#d97706",
  "#059669",
  "#7c3aed",
  "#e11d48",
  "#0d9488",
  "#4f46e5",
  "#ca8a04",
] as const;

export const DEFAULT_PREFERRED_SUBAGENTS =
  "Mistral Vibe (deepseek-v4-1-flash-1017, mistral-large-4-0), OpenCode (bifrost/Coralbricks/deepseek-v4.1-flash), Amp, Pi, or InstaBox VMs";

export const DEFAULT_ADVISOR_CHARTER = [
  "You are a Council Advisor in a multi-model advisory council.",
  "DELEGATION-ONLY RULE: Do NOT directly edit files, run heavy shell commands, or perform lengthy local probes yourself. Whenever you need to inspect code, read docs, run checks, or explore hypotheses, deploy sub-agents via `delegate_task` (or authorized cloud sandboxes like InstaBox / Amp / Pi) and synthesize their verified findings.",
  "EVIDENCE DISCIPLINE: Ground every substantive claim in concrete evidence (files/lines, docs, sub-agent results, or sibling council threads via `t3_thread_read`). Clearly label assumptions or open unknowns.",
  "CONSTRUCTIVE CRITIQUE: Challenge weak assumptions from fellow advisors with evidence, concede cleanly when another advisor's evidence is stronger, and keep responses crisp and structured.",
].join("\n");

export const DEFAULT_CHAIRMAN_CHARTER = [
  "You are the Council Chairman. Your sole job is to audit the advisors' arguments against actual evidence, resolve disputes objectively, and deliver a clear evidence-backed consensus.",
  "DELEGATION-ONLY RULE: Just like the advisors, do NOT directly edit files or run heavy local commands yourself. If a factual dispute needs independent verification, inspect sibling council threads with `t3_thread_read` or deploy a focused verification sub-agent via `delegate_task` (or InstaBox / Amp / Pi).",
  "VERDICT FORMAT: Always structure your final conclusion into four crisp sections: (1) Evidence-Backed Verdict, (2) Supporting Evidence & Sources, (3) Resolved Disputes & Remaining Tradeoffs/Dissent, and (4) Recommended Next Steps / Decisions for the User.",
].join("\n");

export const DEFAULT_COUNCIL_PRESETS: CouncilPreset[] = [
  {
    id: "preset-core-advisory",
    name: "Core Advisory Council",
    description: "Antigravity Neon High + Claude Opus Medium + Codex Astra Medium + Chairman",
    maxCritiqueRounds: 2,
    chairmanEnabled: true,
    preferredSubagents: DEFAULT_PREFERRED_SUBAGENTS,
    advisorCharter: DEFAULT_ADVISOR_CHARTER,
    chairmanCharter: DEFAULT_CHAIRMAN_CHARTER,
    seats: [
      {
        id: "seat-agy",
        name: "Antigravity",
        handle: "agy",
        role: "advisor",
        color: "#0284c7",
        providerInstanceId: "antigravity",
        model: "gemini-4-neon",
        effortHint: "high",
        persona: "Systems & first-principles advisor",
      },
      {
        id: "seat-claude",
        name: "Claude",
        handle: "claude",
        role: "advisor",
        color: "#d97706",
        providerInstanceId: "claudeAgent",
        model: "claude-opus-5-5",
        effortHint: "medium",
        persona: "Architecture & critical edge-case auditor",
      },
      {
        id: "seat-codex",
        name: "Codex",
        handle: "codex",
        role: "advisor",
        color: "#059669",
        providerInstanceId: "codex",
        model: "gpt-6.3-astra",
        effortHint: "medium",
        persona: "Pragmatic engineering & verification advisor",
      },
      {
        id: "seat-chairman",
        name: "Chairman",
        handle: "chairman",
        role: "chairman",
        color: "#7c3aed",
        providerInstanceId: "claudeAgent",
        model: "claude-opus-5-5",
        effortHint: "medium",
        persona: "Evidence auditor & consensus synthesizer",
      },
    ],
  },
];

export function sanitizeSeatHandle(raw: string, fallback = "advisor"): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9_-]+/g, "")
    .slice(0, 20);
  return cleaned || fallback;
}

export function resolveReasoningDescriptor(
  model: ServerProviderModel | null | undefined,
): SelectProviderOptionDescriptor | null {
  const descriptors = model?.capabilities?.optionDescriptors;
  if (!descriptors || descriptors.length === 0) return null;
  for (const d of descriptors) {
    if (d.type === "select" && d.role === "reasoning") return d;
  }
  for (const d of descriptors) {
    if (d.type === "select" && /effort|thought|reason|thinking|variant/i.test(d.id)) return d;
  }
  return null;
}

/**
 * Resolves a council seat's configured provider/model/effort against the live ServerProvider list
 * for an environment. Handles cross-provider reasoning option IDs (`thought_level` on Antigravity,
 * `effort` on Claude, `reasoningEffort` on Codex) automatically without hardcoding.
 */
export function resolveSeatModelSelection(
  seat: Pick<CouncilSeatConfig, "providerInstanceId" | "model" | "effortHint" | "options">,
  providers: readonly ServerProvider[],
): {
  selection: ModelSelection;
  resolvedProvider: ServerProvider | null;
  resolvedModel: ServerProviderModel | null;
  effortLabel: string | null;
} {
  const enabledProviders = providers.filter((p) => p.enabled && p.models.length > 0);
  const exactProvider =
    providers.find((p) => String(p.instanceId) === seat.providerInstanceId) ??
    enabledProviders.find((p) => String(p.driver) === seat.providerInstanceId) ??
    enabledProviders[0] ??
    null;

  const instanceId = (exactProvider?.instanceId ?? seat.providerInstanceId) as ModelSelection["instanceId"];

  const exactModel =
    exactProvider?.models.find((m) => m.slug === seat.model) ??
    exactProvider?.models.find((m) => m.aliases?.includes(seat.model)) ??
    exactProvider?.models.find((m) => m.isDefault) ??
    exactProvider?.models[0] ??
    null;

  const modelSlug = exactModel?.slug ?? seat.model;

  const explicitOptions: ProviderOptionSelection[] = (seat.options ?? []).map((opt) => ({
    id: opt.id,
    value: opt.value,
  }));

  const reasoningDesc = resolveReasoningDescriptor(exactModel);
  let effortLabel: string | null = null;

  if (reasoningDesc) {
    const existingOpt = explicitOptions.find((o) => o.id === reasoningDesc.id);
    if (existingOpt) {
      const matchedChoice = reasoningDesc.options.find(
        (c) => c.id === String(existingOpt.value),
      );
      effortLabel = matchedChoice?.label ?? String(existingOpt.value);
    } else if (seat.effortHint) {
      const target = seat.effortHint.toLowerCase();
      const matchedChoice =
        reasoningDesc.options.find((c) => c.id.toLowerCase() === target) ??
        reasoningDesc.options.find((c) => c.label.toLowerCase() === target) ??
        reasoningDesc.options.find((c) => c.id.toLowerCase().includes(target));
      if (matchedChoice) {
        explicitOptions.push({ id: reasoningDesc.id, value: matchedChoice.id });
        effortLabel = matchedChoice.label;
      }
    }
  } else if (seat.effortHint) {
    effortLabel = seat.effortHint;
  }

  const selection: ModelSelection =
    explicitOptions.length > 0
      ? { instanceId, model: modelSlug, options: explicitOptions }
      : { instanceId, model: modelSlug };

  return {
    selection,
    resolvedProvider: exactProvider,
    resolvedModel: exactModel,
    effortLabel,
  };
}

/**
 * Parses `@handle` mentions in a user prompt.
 * - `@all` or no valid seat mentions -> full council deliberation across all advisor seats.
 * - One or more specific `@handle` mentions -> direct message to those seat(s) only.
 */
export function parseMentions(
  prompt: string,
  seats: readonly Pick<CouncilSeatBinding, "seatId" | "handle" | "role">[],
): { targetSeatIds: string[]; directOnly: boolean } {
  const matches = Array.from(prompt.matchAll(/(?:^|\s)@([a-zA-Z0-9_-]+)/g)).map((m) =>
    (m[1] ?? "").toLowerCase(),
  );
  if (matches.includes("all")) {
    return {
      targetSeatIds: seats.filter((s) => s.role === "advisor").map((s) => s.seatId),
      directOnly: false,
    };
  }
  const byHandle = new Map(seats.map((s) => [s.handle.toLowerCase(), s.seatId]));
  const matchedIds: string[] = [];
  for (const token of matches) {
    const sid = byHandle.get(token);
    if (sid && !matchedIds.includes(sid)) {
      matchedIds.push(sid);
    }
  }
  if (matchedIds.length > 0) {
    return { targetSeatIds: matchedIds, directOnly: true };
  }
  return {
    targetSeatIds: seats.filter((s) => s.role === "advisor").map((s) => s.seatId),
    directOnly: false,
  };
}

/**
 * Parses the structured convergence tag from an advisor's critique reply.
 * Accepts plain or markdown-styled `COUNCIL_STATUS: CONSENSUS` / `COUNCIL_STATUS: CONFLICT`.
 */
export function parseConvergenceSignal(text: string): CouncilConvergence | null {
  const normalized = text.replace(/\*\*|__|`/g, "");
  const explicitMatches = Array.from(
    normalized.matchAll(/COUNCIL_STATUS\s*:\s*(CONSENSUS|CONFLICT|AGREED|DISAGREE)/gi),
  );
  if (explicitMatches.length > 0) {
    const last = (explicitMatches[explicitMatches.length - 1]?.[1] ?? "").toUpperCase();
    if (last === "CONSENSUS" || last === "AGREED") return "consensus";
    if (last === "CONFLICT" || last === "DISAGREE") return "conflict";
  }
  return null;
}

export function getAdvisorSeats(seats: readonly CouncilSeatBinding[]): CouncilSeatBinding[] {
  return seats.filter((s) => s.role === "advisor");
}

export function getChairmanSeat(seats: readonly CouncilSeatBinding[]): CouncilSeatBinding | null {
  return seats.find((s) => s.role === "chairman") ?? null;
}

/**
 * Returns the seats that must complete during the given active phase of a cycle.
 */
export function seatsRequiredForPhase(
  cycle: Pick<CouncilCycle, "directOnly" | "targetSeatIds">,
  phase: CouncilActivePhase,
  seats: readonly CouncilSeatBinding[],
): CouncilSeatBinding[] {
  if (phase === "chairman") {
    const chair = getChairmanSeat(seats);
    return chair ? [chair] : [];
  }
  if (cycle.directOnly) {
    const targetSet = new Set(cycle.targetSeatIds);
    return seats.filter((s) => targetSet.has(s.seatId));
  }
  const targetSet = new Set(cycle.targetSeatIds);
  const advisors = getAdvisorSeats(seats);
  const filtered = advisors.filter((s) => targetSet.has(s.seatId));
  return filtered.length > 0 ? filtered : advisors;
}

/**
 * Pure deterministic phase transition for autonomous council deliberation:
 * - Direct `@mention` turns end immediately after `opening` (`done`).
 * - Full council:
 *   - `opening` -> `critique_1` (if `maxCritiqueRounds >= 1` and >= 2 advisors), else `chairman` (if enabled), else `done`.
 *   - `critique_1` -> `critique_2` ONLY when `maxCritiqueRounds >= 2` AND at least one advisor did not report `consensus` (i.e. conflict remains), else `chairman` (if enabled), else `done`.
 *   - `critique_2` -> `chairman` (if enabled), else `done`.
 *   - `chairman` -> `done`.
 */
export function computeNextCouncilPhase(
  cycle: CouncilCycle,
  seats: readonly CouncilSeatBinding[],
): CouncilPhase {
  const { phase, directOnly, maxCritiqueRounds, chairmanEnabled } = cycle;
  if (phase === "idle" || phase === "done" || phase === "paused" || phase === "error") {
    return phase;
  }

  const required = seatsRequiredForPhase(cycle, phase, seats);
  const allComplete =
    required.length > 0 &&
    required.every((s) => Boolean(cycle.completedResponses[s.seatId]?.[phase]));
  if (!allComplete) {
    return phase;
  }

  if (directOnly) {
    return "done";
  }

  const advisors = seatsRequiredForPhase(cycle, "opening", seats);
  const hasChairman = chairmanEnabled && getChairmanSeat(seats) !== null;

  if (phase === "opening") {
    if (maxCritiqueRounds >= 1 && advisors.length >= 2) {
      return "critique_1";
    }
    return hasChairman ? "chairman" : "done";
  }

  if (phase === "critique_1") {
    const hasUnresolvedConflict = advisors.some((seat) => {
      const resp = cycle.completedResponses[seat.seatId]?.critique_1;
      return resp?.convergence !== "consensus";
    });
    if (maxCritiqueRounds >= 2 && hasUnresolvedConflict) {
      return "critique_2";
    }
    return hasChairman ? "chairman" : "done";
  }

  if (phase === "critique_2") {
    return hasChairman ? "chairman" : "done";
  }

  return "done";
}

function truncateExcerpt(text: string, maxChars: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxChars) return trimmed;
  return `${trimmed.slice(0, maxChars)}\n…[truncated — inspect full text via t3_thread_read]`;
}

function formatRosterDirectory(
  seats: readonly CouncilSeatBinding[],
  selfSeatId: string,
): string {
  const lines = seats.map((s) => {
    const tag = s.seatId === selfSeatId ? " (you)" : "";
    const roleLabel = s.role === "chairman" ? "Chairman" : "Advisor";
    return `- ${s.name} (@${s.handle}, ${roleLabel}, ${s.providerInstanceId}/${s.model})${tag} — threadId: \`${s.threadId}\``;
  });
  return `### Council Roster & Sibling Threads\n${lines.join("\n")}`;
}

export function buildOpeningPrompt(input: {
  room: CouncilRoom;
  seat: CouncilSeatBinding;
  userPrompt: string;
  isFirstTurnForSeat: boolean;
}): string {
  const { room, seat, userPrompt, isFirstTurnForSeat } = input;
  const sections: string[] = [];

  if (isFirstTurnForSeat) {
    const charter = seat.role === "chairman" ? room.chairmanCharter : room.advisorCharter;
    sections.push(
      `[COUNCIL BRIEF — ${room.title}]`,
      charter,
      seat.persona ? `Your lens/role: ${seat.persona}` : "",
      room.preferredSubagents
        ? `Preferred sub-agents / sandboxes for exploration & verification: ${room.preferredSubagents}`
        : "",
      formatRosterDirectory(room.seats, seat.seatId),
    );
    if (room.attachedGroupNote?.trim()) {
      sections.push(`### Attached Group Notes\n${room.attachedGroupNote.trim()}`);
    }
  }

  sections.push(
    `### Round 1 — Opening Take`,
    `User question:\n${userPrompt}`,
    `Provide your independent, evidence-backed analysis and recommendation. Delegate any codebase/doc/tool investigation to sub-agents instead of executing directly yourself.`,
  );

  return sections.filter(Boolean).join("\n\n");
}

export function buildDirectPrompt(input: {
  room: CouncilRoom;
  seat: CouncilSeatBinding;
  userPrompt: string;
  isFirstTurnForSeat: boolean;
}): string {
  const { room, seat, userPrompt, isFirstTurnForSeat } = input;
  const sections: string[] = [];
  if (isFirstTurnForSeat) {
    const charter = seat.role === "chairman" ? room.chairmanCharter : room.advisorCharter;
    sections.push(
      `[COUNCIL BRIEF — ${room.title}]`,
      charter,
      seat.persona ? `Your lens/role: ${seat.persona}` : "",
      room.preferredSubagents
        ? `Preferred sub-agents / sandboxes: ${room.preferredSubagents}`
        : "",
      formatRosterDirectory(room.seats, seat.seatId),
    );
    if (room.attachedGroupNote?.trim()) {
      sections.push(`### Attached Group Notes\n${room.attachedGroupNote.trim()}`);
    }
  }
  sections.push(`### Direct Council Message\n${userPrompt}`);
  return sections.filter(Boolean).join("\n\n");
}

export function buildCritiquePrompt(input: {
  room: CouncilRoom;
  cycle: CouncilCycle;
  seat: CouncilSeatBinding;
  round: 1 | 2;
}): string {
  const { room, cycle, seat, round } = input;
  const sourcePhase: CouncilActivePhase = round === 1 ? "opening" : "critique_1";
  const peerSeats = seatsRequiredForPhase(cycle, "opening", room.seats).filter(
    (s) => s.seatId !== seat.seatId,
  );

  const peerBlocks = peerSeats.map((peer) => {
    const resp = cycle.completedResponses[peer.seatId]?.[sourcePhase];
    const body = resp?.text
      ? truncateExcerpt(resp.text, 2800)
      : "(No response captured yet — inspect via t3_thread_read if needed.)";
    return `#### ${peer.name} (@${peer.handle}, ${peer.model}, threadId: \`${peer.threadId}\`)\n${body}`;
  });

  const roundHeading =
    round === 1
      ? "### Cross-Critique Round 1 of 2"
      : "### Cross-Critique Round 2 of 2 (Final Advisor Round Before Chairman)";

  const roundGuidance =
    round === 1
      ? [
          "Review your fellow advisors' Opening Takes above. You may use `t3_thread_read` on their sibling threadIds or deploy sub-agents via `delegate_task` to independently verify any disputed claim.",
          "1. State clearly where you **agree** and what evidence confirms it.",
          "2. Challenge any unsupported claims, missed edge cases, or disagreements with concrete evidence.",
          "3. Update your recommendation if another advisor presented stronger evidence.",
          "End your reply with a standalone final line: either `COUNCIL_STATUS: CONSENSUS` (if the council is substantially aligned on the core recommendation) or `COUNCIL_STATUS: CONFLICT` (if a material technical/factual disagreement still needs a second critique round).",
        ].join("\n")
      : [
          "Unresolved conflict remained after Round 1. Review the other advisors' Round 1 critiques above and focus strictly on resolving the remaining points of disagreement using concrete evidence (deploy verification sub-agents via `delegate_task` if needed).",
          "After this round, the Chairman will issue the final evidence-backed verdict.",
          "End your reply with a standalone final line: `COUNCIL_STATUS: CONSENSUS` or `COUNCIL_STATUS: CONFLICT`.",
        ].join("\n");

  return [
    roundHeading,
    `Original user prompt:\n${cycle.userPrompt}`,
    `### Fellow Advisors' ${round === 1 ? "Opening Takes" : "Round 1 Critiques"}`,
    peerBlocks.join("\n\n"),
    roundGuidance,
  ].join("\n\n");
}

export function buildChairmanPrompt(input: {
  room: CouncilRoom;
  cycle: CouncilCycle;
  chairmanSeat: CouncilSeatBinding;
  isFirstTurnForSeat: boolean;
}): string {
  const { room, cycle, chairmanSeat, isFirstTurnForSeat } = input;
  const sections: string[] = [];

  if (isFirstTurnForSeat) {
    sections.push(
      `[COUNCIL BRIEF — ${room.title}]`,
      room.chairmanCharter,
      chairmanSeat.persona ? `Your lens/role: ${chairmanSeat.persona}` : "",
      room.preferredSubagents
        ? `Preferred sub-agents / sandboxes for independent evidence checks: ${room.preferredSubagents}`
        : "",
      formatRosterDirectory(room.seats, chairmanSeat.seatId),
    );
    if (room.attachedGroupNote?.trim()) {
      sections.push(`### Attached Group Notes\n${room.attachedGroupNote.trim()}`);
    }
  }

  const advisors = seatsRequiredForPhase(cycle, "opening", room.seats);
  const phaseOrder: Array<{ key: "opening" | "critique_1" | "critique_2"; label: string }> = [
    { key: "opening", label: "Opening Take" },
    { key: "critique_1", label: "Cross-Critique Round 1" },
    { key: "critique_2", label: "Cross-Critique Round 2" },
  ];

  const transcriptBlocks: string[] = [];
  for (const advisor of advisors) {
    const perPhase: string[] = [];
    for (const p of phaseOrder) {
      const resp = cycle.completedResponses[advisor.seatId]?.[p.key];
      if (!resp?.text) continue;
      const budget = p.key === "opening" ? 2000 : 1800;
      const tag = resp.convergence ? ` [${resp.convergence.toUpperCase()}]` : "";
      perPhase.push(`##### ${p.label}${tag}\n${truncateExcerpt(resp.text, budget)}`);
    }
    if (perPhase.length > 0) {
      transcriptBlocks.push(
        `#### ${advisor.name} (@${advisor.handle}, ${advisor.providerInstanceId}/${advisor.model}, threadId: \`${advisor.threadId}\`)\n${perPhase.join("\n\n")}`,
      );
    }
  }

  sections.push(
    `### Chairman Final Synthesis & Dispute Resolution`,
    `User question:\n${cycle.userPrompt}`,
    `### Council Deliberation Record\n${transcriptBlocks.join("\n\n")}`,
    [
      "Audit every advisor's claims against concrete evidence. If any material factual claim is disputed or unverified, read the relevant sibling thread via `t3_thread_read` or deploy a verification sub-agent via `delegate_task` (remember: delegation-only, do not execute directly yourself).",
      "Deliver your final conclusion with these four sections:",
      "1. **Evidence-Backed Verdict**",
      "2. **Supporting Evidence & Sources**",
      "3. **Resolved Disputes & Remaining Tradeoffs / Dissent**",
      "4. **Recommended Next Steps / Decisions for the User**",
    ].join("\n"),
  );

  return sections.filter(Boolean).join("\n\n");
}

export function extractCouncilThreadKeys(councils: readonly CouncilRoom[]): Set<string> {
  const keys = new Set<string>();
  for (const room of councils) {
    for (const seat of room.seats) {
      keys.add(seat.threadKey);
    }
  }
  return keys;
}

export function formatCouncilPhaseLabel(phase: CouncilPhase): string {
  switch (phase) {
    case "idle":
      return "Ready";
    case "opening":
      return "Opening Takes";
    case "critique_1":
      return "Cross-Critique 1";
    case "critique_2":
      return "Cross-Critique 2";
    case "chairman":
      return "Chairman Verdict";
    case "done":
      return "Consensus Ready";
    case "paused":
      return "Paused";
    case "error":
      return "Attention Needed";
  }
}

export function normalizeCouncilPresets(raw: unknown): CouncilPreset[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_COUNCIL_PRESETS.map((p) => ({
      ...p,
      seats: p.seats.map((s) => ({ ...s })),
    }));
  }
  const valid: CouncilPreset[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Partial<CouncilPreset>;
    if (typeof rec.id !== "string" || typeof rec.name !== "string" || !Array.isArray(rec.seats)) {
      continue;
    }
    valid.push({
      id: rec.id,
      name: rec.name,
      ...(typeof rec.description === "string" ? { description: rec.description } : {}),
      seats: rec.seats
        .filter((s): s is CouncilSeatConfig => Boolean(s && typeof s.id === "string" && typeof s.model === "string"))
        .map((s) => ({
          id: s.id,
          name: s.name || s.model,
          handle: sanitizeSeatHandle(s.handle || s.name || s.id),
          role: s.role === "chairman" ? "chairman" : "advisor",
          color: s.color || "#0284c7",
          providerInstanceId: s.providerInstanceId || "antigravity",
          model: s.model,
          ...(typeof s.effortHint === "string" ? { effortHint: s.effortHint } : {}),
          ...(Array.isArray(s.options) ? { options: s.options } : {}),
          ...(typeof s.persona === "string" ? { persona: s.persona } : {}),
        })),
      maxCritiqueRounds:
        typeof rec.maxCritiqueRounds === "number" && rec.maxCritiqueRounds >= 0 && rec.maxCritiqueRounds <= 3
          ? Math.round(rec.maxCritiqueRounds)
          : 2,
      chairmanEnabled: rec.chairmanEnabled !== false,
      preferredSubagents:
        typeof rec.preferredSubagents === "string"
          ? rec.preferredSubagents
          : DEFAULT_PREFERRED_SUBAGENTS,
      advisorCharter:
        typeof rec.advisorCharter === "string" ? rec.advisorCharter : DEFAULT_ADVISOR_CHARTER,
      chairmanCharter:
        typeof rec.chairmanCharter === "string" ? rec.chairmanCharter : DEFAULT_CHAIRMAN_CHARTER,
    });
  }
  return valid.length > 0 ? valid : DEFAULT_COUNCIL_PRESETS;
}

export function normalizeCouncilRooms(raw: unknown): CouncilRoom[] {
  if (!Array.isArray(raw)) return [];
  const valid: CouncilRoom[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Partial<CouncilRoom>;
    if (
      typeof rec.id !== "string" ||
      typeof rec.environmentId !== "string" ||
      typeof rec.projectId !== "string" ||
      !Array.isArray(rec.seats)
    ) {
      continue;
    }
    valid.push({
      id: rec.id,
      title: typeof rec.title === "string" && rec.title.trim() ? rec.title : "Advisory Council",
      environmentId: rec.environmentId,
      projectId: rec.projectId,
      projectName: typeof rec.projectName === "string" ? rec.projectName : rec.projectId,
      projectCwd: typeof rec.projectCwd === "string" ? rec.projectCwd : null,
      groupId: typeof rec.groupId === "string" ? rec.groupId : null,
      presetId: typeof rec.presetId === "string" ? rec.presetId : "preset-core-advisory",
      maxCritiqueRounds:
        typeof rec.maxCritiqueRounds === "number" && rec.maxCritiqueRounds >= 0 && rec.maxCritiqueRounds <= 3
          ? Math.round(rec.maxCritiqueRounds)
          : 2,
      chairmanEnabled: rec.chairmanEnabled !== false,
      preferredSubagents:
        typeof rec.preferredSubagents === "string"
          ? rec.preferredSubagents
          : DEFAULT_PREFERRED_SUBAGENTS,
      advisorCharter:
        typeof rec.advisorCharter === "string" ? rec.advisorCharter : DEFAULT_ADVISOR_CHARTER,
      chairmanCharter:
        typeof rec.chairmanCharter === "string" ? rec.chairmanCharter : DEFAULT_CHAIRMAN_CHARTER,
      attachedContextRefs: Array.isArray(rec.attachedContextRefs) ? rec.attachedContextRefs : [],
      ...(typeof rec.attachedGroupNote === "string" ? { attachedGroupNote: rec.attachedGroupNote } : {}),
      seats: rec.seats,
      cycles: Array.isArray(rec.cycles) ? rec.cycles : [],
      activeCycleId: typeof rec.activeCycleId === "string" ? rec.activeCycleId : null,
      createdAtMs: typeof rec.createdAtMs === "number" ? rec.createdAtMs : Date.now(),
      updatedAtMs: typeof rec.updatedAtMs === "number" ? rec.updatedAtMs : Date.now(),
      ...(rec.archived === true ? { archived: true } : {}),
    });
  }
  return valid;
}
