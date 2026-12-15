import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type {
  ThreadPendingApproval,
  ThreadPendingUserInput,
} from "@t3tools/client-runtime/state/thread-requests";
import {
  AuthOrchestrationOperateScope,
  type EnvironmentId,
  type ProviderApprovalDecision,
  type RuntimeRequestId,
  type ThreadId,
} from "@t3tools/contracts";
import {
  AlertCircleIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  HelpCircleIcon,
  MonitorIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";

import { ApprovalText } from "../components/chat/ApprovalText";
import { ComposerPendingApprovalActions } from "../components/chat/ComposerPendingApprovalActions";
import { useEnvironmentScope } from "../state/session";
import { environmentThreadDetails, threadEnvironment } from "../state/threads";
import { useAtomCommand } from "../state/use-atom-command";
import type { CustomThreadItem } from "./types";

interface NeedsYouCardProps {
  thread: CustomThreadItem;
  groupName?: string | null;
  groupColor?: string | null;
  onOpenChat: (thread: CustomThreadItem) => void;
}

function InlineApprovalSection({
  thread,
  approval,
}: {
  thread: CustomThreadItem;
  approval: ThreadPendingApproval;
}) {
  const envId = thread.environmentId as EnvironmentId;
  const threadId = thread.id as ThreadId;
  const canRespond = useEnvironmentScope(envId, AuthOrchestrationOperateScope);
  const respond = useAtomCommand(threadEnvironment.respondToApproval, { reportFailure: false });
  const [responding, setResponding] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRespond = async (
    requestId: RuntimeRequestId,
    decision: ProviderApprovalDecision,
  ) => {
    if (!canRespond || responding) return;
    setResponding(true);
    setError(null);
    const result = await respond({
      environmentId: envId,
      input: { threadId, requestId, decision },
    });
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      const failure = squashAtomCommandFailure(result);
      setError(failure instanceof Error ? failure.message : "Failed to submit approval decision.");
    } else if (result._tag === "Success") {
      setReceipt(
        decision === "decline"
          ? "Declined — sent to session"
          : decision === "acceptForSession"
            ? "Always allowed — sent to session"
            : "Approved — sent to session",
      );
    }
    setResponding(false);
    return result;
  };

  return (
    <div className="space-y-2">
      <div className="rounded-md border border-border/70 bg-muted/50 px-2.5 py-1.5 font-mono text-[11px] text-foreground/90 max-h-24 overflow-auto">
        <ApprovalText text={approval.detail || approval.requestKind} />
      </div>
      {approval.reason ? (
        <p className="text-[11px] text-muted-foreground">{approval.reason}</p>
      ) : null}
      {receipt ? (
        <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-500">
          <CheckCircle2Icon className="size-3.5" />
          {receipt}
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5">
          <ComposerPendingApprovalActions
            environmentId={envId}
            requestId={approval.requestId}
            isResponding={responding}
            canRespond={approval.responseCapability === "live"}
            disabled={!canRespond}
            options={approval.options}
            onRespondToApproval={handleRespond}
          />
        </div>
      )}
      {error ? (
        <p role="alert" className="text-[11px] text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function InlineUserInputSection({
  thread,
  userInput,
}: {
  thread: CustomThreadItem;
  userInput: ThreadPendingUserInput;
}) {
  const envId = thread.environmentId as EnvironmentId;
  const threadId = thread.id as ThreadId;
  const canRespond = useEnvironmentScope(envId, AuthOrchestrationOperateScope);
  const respond = useAtomCommand(threadEnvironment.respondToUserInput, { reportFailure: false });
  const dismiss = useAtomCommand(threadEnvironment.dismissUserInput, { reportFailure: false });
  const [responding, setResponding] = useState(false);
  const [customText, setCustomText] = useState("");
  const [showCustom, setShowCustom] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const firstQuestion = userInput.questions[0];
  const isSingleQuestion = userInput.questions.length === 1;
  const isLive = userInput.responseCapability !== "not_resumable";

  const submitAnswer = async (questionId: string, answer: string) => {
    if (!canRespond || responding || !isLive || !answer.trim()) return;
    setResponding(true);
    setError(null);
    const result = await respond({
      environmentId: envId,
      input: {
        threadId,
        requestId: userInput.requestId,
        answers: { [questionId]: answer.trim() },
      },
    });
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      const failure = squashAtomCommandFailure(result);
      setError(failure instanceof Error ? failure.message : "Failed to submit answer.");
    } else if (result._tag === "Success") {
      setReceipt(`Answered: ${answer.trim()}`);
    }
    setResponding(false);
  };

  const handleDismiss = async () => {
    if (!canRespond || responding) return;
    setResponding(true);
    setError(null);
    const result = await dismiss({
      environmentId: envId,
      input: { threadId, requestId: userInput.requestId },
    });
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      const failure = squashAtomCommandFailure(result);
      setError(failure instanceof Error ? failure.message : "Failed to dismiss question.");
    } else if (result._tag === "Success") {
      setReceipt("Dismissed");
    }
    setResponding(false);
  };

  if (!firstQuestion) return null;

  return (
    <div className="space-y-2">
      <p className="text-[11.5px] leading-snug text-foreground/90">
        {firstQuestion.question}
      </p>
      {!isSingleQuestion ? (
        <p className="text-[10.5px] text-muted-foreground">
          +{userInput.questions.length - 1} more question
          {userInput.questions.length - 1 === 1 ? "" : "s"} — open chat to answer all
        </p>
      ) : null}
      {receipt ? (
        <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-500">
          <CheckCircle2Icon className="size-3.5" />
          {receipt}
        </p>
      ) : isSingleQuestion ? (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {firstQuestion.options.map((opt) => (
              <button
                key={opt.label}
                type="button"
                disabled={!canRespond || responding || !isLive}
                onClick={() => void submitAnswer(firstQuestion.id, opt.label)}
                className="rounded-md border border-border bg-secondary/70 px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-50"
                title={opt.description}
              >
                {opt.label}
              </button>
            ))}
            {firstQuestion.allowCustomAnswer !== false ? (
              <button
                type="button"
                disabled={!canRespond || responding || !isLive}
                onClick={() => setShowCustom((v) => !v)}
                className="rounded-md border border-border/70 px-2 py-1 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
              >
                Other…
              </button>
            ) : null}
            {userInput.dismissible ? (
              <button
                type="button"
                disabled={!canRespond || responding}
                onClick={() => void handleDismiss()}
                className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
                title="Dismiss question"
              >
                <XIcon className="size-3" />
              </button>
            ) : null}
          </div>
          {showCustom ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitAnswer(firstQuestion.id, customText);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder="Type your answer…"
                className="h-7 flex-1 rounded-md border border-border bg-background px-2 text-[11.5px] text-foreground outline-none focus:border-ring"
              />
              <button
                type="submit"
                disabled={!customText.trim() || responding}
                className="h-7 rounded-md bg-primary px-2.5 text-[11px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                Send
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-[11px] text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function NeedsYouCard({
  thread,
  groupName,
  groupColor,
  onOpenChat,
}: NeedsYouCardProps) {
  const ref = scopeThreadRef(thread.environmentId as EnvironmentId, thread.id as ThreadId);
  const pending = useAtomValue(environmentThreadDetails.pendingRequestsAtom(ref));
  const approval = pending?.approvals[0] ?? null;
  const userInput = !approval ? (pending?.userInputs[0] ?? null) : null;
  const isQuestion = Boolean(userInput && !approval);

  return (
    <div className="overflow-hidden rounded-xl border border-border/55 bg-card/90 shadow-xs transition-colors hover:border-border">
      {/* Subtle Glasshouse-style tinted card header band */}
      <div className="flex items-start justify-between gap-2.5 border-b border-border/45 bg-secondary/25 px-3.5 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {isQuestion ? (
              <HelpCircleIcon className="size-3.5 shrink-0 text-sky-400/90" />
            ) : (
              <AlertCircleIcon className="size-3.5 shrink-0 text-amber-400/90" />
            )}
            <span className="truncate text-[12.5px] font-medium tracking-[-0.01em] text-foreground">
              {thread.title}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted-foreground">
            {groupName ? (
              <span className="inline-flex items-center gap-1 text-foreground/75">
                <span
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: groupColor ?? "#0284c7" }}
                />
                {groupName}
              </span>
            ) : null}
            <span>{thread.projectName}</span>
            <span className="inline-flex items-center gap-0.5 rounded-full border border-border/50 bg-background/60 px-1.5 py-0 font-mono text-[9.5px] tabular-nums">
              <MonitorIcon className="size-2.5 opacity-60" />
              {thread.environmentLabel}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpenChat(thread)}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border/60 bg-background/70 px-2.5 py-1 text-[11px] font-medium text-foreground/85 transition-colors hover:border-border hover:bg-accent hover:text-foreground"
        >
          Open chat
          <ArrowRightIcon className="size-3 opacity-70" />
        </button>
      </div>

      <div className="px-3.5 py-3">
        {approval ? (
          <InlineApprovalSection thread={thread} approval={approval} />
        ) : userInput ? (
          <InlineUserInputSection thread={thread} userInput={userInput} />
        ) : (
          <p className="text-[11.5px] text-muted-foreground">
            Waiting for your approval or input — open chat to review.
          </p>
        )}
      </div>
    </div>
  );
}
