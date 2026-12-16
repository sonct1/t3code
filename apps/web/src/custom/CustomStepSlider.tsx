import { Slider } from "@base-ui/react/slider";
import type { LucideIcon } from "lucide-react";
import { type CSSProperties, type ReactNode, useState } from "react";

import { cn } from "../lib/utils";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";

const UNITS_PER_STEP = 100;
const EDGE_PX = 13;
const STOP_POSITION = "left-[calc(var(--edge)+(100%-var(--edge)*2)*var(--at))]";

const HEAT_STOPS: ReadonlyArray<readonly [number, readonly [number, number, number]]> = [
  [0, [96, 165, 250]],
  [0.35, [129, 140, 248]],
  [0.6, [192, 132, 252]],
  [0.82, [244, 114, 182]],
  [1, [251, 146, 60]],
];

/** Cool-to-warm effort gradient along the slider track (0 = blue, 1 = amber/orange). */
export function effortHeatColor(progress: number): string {
  const clamped = Math.min(Math.max(progress, 0), 1);
  const upper = HEAT_STOPS.findIndex(([at]) => at >= clamped);
  const hiIdx = upper <= 0 ? 1 : upper;
  const [toAt, to] = HEAT_STOPS[hiIdx]!;
  const [fromAt, from] = HEAT_STOPS[hiIdx - 1]!;
  const mix = toAt === fromAt ? 0 : (clamped - fromAt) / (toAt - fromAt);
  return `rgb(${from
    .map((channel, index) => Math.round(channel + (to[index]! - channel) * mix))
    .join(" ")})`;
}

export interface CustomStepChoice {
  readonly id: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly isDefault?: boolean | undefined;
  readonly icon?: LucideIcon | undefined;
  readonly toneClassName?: string | undefined;
  readonly disabled?: boolean | undefined;
}

/**
 * Discrete step slider for reasoning effort and permission modes.
 * Supports drag, click-anywhere, keyboard arrows/Home/End, and pointer hover preview.
 */
export function CustomStepSlider(props: {
  label: string;
  choices: ReadonlyArray<CustomStepChoice>;
  value: string;
  offScaleLabel?: string | undefined;
  disabled?: boolean | undefined;
  showLabels?: boolean | undefined;
  toneAt?: (progress: number) => string;
  valueText?: (choice: CustomStepChoice) => string;
  onChange: (id: string) => void;
  children?: (choice: CustomStepChoice, previewing: boolean) => ReactNode;
}) {
  const { choices } = props;
  const found = choices.findIndex((choice) => choice.id === props.value);
  const unset = found < 0;
  const index = unset
    ? Math.max(
        0,
        choices.findIndex((choice) => choice.isDefault),
      )
    : found;
  const max = Math.max(choices.length - 1, 1);
  const [dragPosition, setDragPosition] = useState<number | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const position = dragPosition ?? index * UNITS_PER_STEP;
  const shown = Math.min(Math.max(Math.round(position / UNITS_PER_STEP), 0), choices.length - 1);
  const progress = max > 0 ? position / (max * UNITS_PER_STEP) : 0;
  const shownChoice = choices[shown];
  const ThumbIcon = unset ? undefined : shownChoice?.icon;
  const previewIndex = dragPosition === null ? (hoverIndex ?? shown) : shown;
  const previewChoice = choices[previewIndex] ?? shownChoice;

  const pick = (next: number) => {
    const choice = choices[Math.min(Math.max(next, 0), choices.length - 1)];
    if (choice && !choice.disabled && choice.id !== props.value) {
      props.onChange(choice.id);
    }
  };

  const step = (direction: number) => {
    for (let at = index + direction; at >= 0 && at < choices.length; at += direction) {
      if (!choices[at]?.disabled) {
        pick(at);
        return;
      }
    }
  };

  const showLabels = props.showLabels ?? true;

  return (
    <Slider.Root
      value={position}
      min={0}
      max={max * UNITS_PER_STEP}
      step={1}
      disabled={props.disabled ?? false}
      thumbAlignment="edge"
      onValueChange={(next, details) => {
        if (details.reason === "keyboard") {
          if (next <= 0) pick(choices.findIndex((choice) => !choice.disabled));
          else if (next >= max * UNITS_PER_STEP)
            pick(choices.findLastIndex((choice) => !choice.disabled));
          else step(Math.sign(next - index * UNITS_PER_STEP));
          return;
        }
        if (details.reason === "drag") setDragPosition(next);
        pick(Math.round(next / UNITS_PER_STEP));
      }}
      onValueCommitted={() => setDragPosition(null)}
      className={cn(
        "group/step [--edge:13px] data-disabled:opacity-64",
        !props.toneAt && shownChoice?.toneClassName,
      )}
      style={
        {
          "--progress": progress,
          ...(props.toneAt ? { "--tone": props.toneAt(progress) } : {}),
        } as CSSProperties
      }
    >
      <Slider.Control
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          const usable = Math.max(box.width - EDGE_PX * 2, 1);
          const ratio = (event.clientX - box.left - EDGE_PX) / usable;
          setHoverIndex(Math.min(Math.max(Math.round(ratio * max), 0), choices.length - 1));
        }}
        onPointerLeave={() => setHoverIndex(null)}
        className="relative h-6.5 cursor-pointer touch-none rounded-xl bg-foreground/6 ring-1 ring-foreground/7 ring-inset has-focus-visible:ring-2 has-focus-visible:ring-foreground/25 inset-shadow-xs inset-shadow-black/35 select-none group-data-disabled/step:cursor-not-allowed"
      >
        <div
          className={cn(
            "absolute inset-y-0 left-0 w-[calc(var(--edge)*2+(100%-var(--edge)*2)*var(--progress))] rounded-xl bg-linear-to-r from-(--tone)/6 to-(--tone)/28 inset-shadow-2xs inset-shadow-white/8 transition-[width] duration-200 ease-out group-data-dragging/step:transition-none",
            unset && "opacity-0",
          )}
        />
        {choices.map((choice, at) => {
          const StopIcon = choice.icon;
          const fraction = choices.length > 1 ? at / max : 0.5;
          return StopIcon ? (
            <StopIcon
              key={choice.id}
              aria-hidden="true"
              className={cn(
                "absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 text-muted-foreground transition-opacity",
                STOP_POSITION,
                choice.disabled && "opacity-40",
                at === shown && !unset && "opacity-0",
              )}
              style={{ "--at": fraction } as CSSProperties}
            />
          ) : (
            <span
              key={choice.id}
              aria-hidden="true"
              className={cn(
                "absolute top-1/2 -ms-0.5 -mt-0.5 size-1 rounded-full bg-foreground/28",
                STOP_POSITION,
                at === shown && !unset && "opacity-0",
              )}
              style={{ "--at": fraction } as CSSProperties}
            />
          );
        })}
        <Slider.Track className="mx-0.75 h-full">
          <Slider.Thumb
            getAriaLabel={() => props.label}
            getAriaValueText={(_, value) => {
              const choice = choices[Math.round(value / UNITS_PER_STEP)];
              if (unset || !choice) return props.offScaleLabel ?? "";
              return props.valueText ? props.valueText(choice) : choice.label;
            }}
            className={cn(
              "flex size-5 items-center justify-center rounded-lg bg-linear-to-b from-white to-zinc-100 shadow-md ring-1 ring-black/25 transition-[inset-inline-start,scale] duration-200 ease-out group-data-dragging/step:scale-106 group-data-dragging/step:transition-[scale]",
              unset && "opacity-0",
            )}
          >
            {ThumbIcon ? (
              <ThumbIcon aria-hidden="true" className="size-3 text-(--tone)" />
            ) : (
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-(--tone)/85"
              />
            )}
          </Slider.Thumb>
        </Slider.Track>
      </Slider.Control>

      {showLabels ? (
        <div
          className="relative mt-1.5 h-4 select-none"
          style={{ "--count": choices.length } as CSSProperties}
        >
          {choices.map((choice, at) => {
            const active = !unset && at === shown;
            const hovered = dragPosition === null && hoverIndex === at;
            const fraction = choices.length > 1 ? at / max : 0.5;
            const alignClass =
              at === 0
                ? "left-0 translate-x-0 text-left"
                : at === choices.length - 1
                  ? "right-0 translate-x-0 text-right"
                  : cn(STOP_POSITION, "-translate-x-1/2 text-center");
            const btn = (
              <button
                key={choice.id}
                type="button"
                tabIndex={-1}
                disabled={props.disabled || choice.disabled}
                onClick={() => pick(at)}
                className={cn(
                  "absolute top-0 max-w-18 cursor-pointer truncate text-[10.5px] leading-4 transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                  alignClass,
                  active
                    ? "font-medium text-foreground"
                    : hovered
                      ? "text-foreground/85"
                      : "text-muted-foreground/75 hover:text-foreground",
                )}
                style={
                  at > 0 && at < choices.length - 1
                    ? ({ "--at": fraction } as CSSProperties)
                    : undefined
                }
              >
                {choice.label}
              </button>
            );
            if (!choice.description) return btn;
            return (
              <SharedTooltipTrigger key={choice.id} render={btn} label={choice.description}>
                {choice.label}
              </SharedTooltipTrigger>
            );
          })}
        </div>
      ) : null}

      {props.children && previewChoice
        ? props.children(previewChoice, dragPosition === null && hoverIndex !== null && hoverIndex !== shown)
        : null}
    </Slider.Root>
  );
}
