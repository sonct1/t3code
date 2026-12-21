import type { SummitLayout } from "./types";

export interface SummitLayoutDefinition {
  readonly value: SummitLayout;
  readonly label: string;
  /** What it does to the sidebar. */
  readonly sidebar: string;
  /** What it does to Home. */
  readonly home: string;
}

export const SUMMIT_LAYOUT_OPTIONS: readonly SummitLayoutDefinition[] = [
  { value: "ridge", label: "Ridge", sidebar: "Named views", home: "Centered composer" },
  { value: "vista", label: "Vista", sidebar: "Slim icon rail", home: "Composer beside activity" },
  { value: "traverse", label: "Traverse", sidebar: "Two-level rail", home: "Task shortcuts" },
  { value: "drift", label: "Drift", sidebar: "Floating timeline", home: "Visual project picker" },
  { value: "horizon", label: "Horizon", sidebar: "Repository panel", home: "Panoramic header" },
];

export function summitLayoutLabel(layout: SummitLayout): string {
  return SUMMIT_LAYOUT_OPTIONS.find((option) => option.value === layout)?.label ?? "Ridge";
}

const LINE = "fill-foreground/25";

function SidebarDrawing({ layout }: { layout: SummitLayout }) {
  const lines = (x: number, width: number, ys: readonly number[]) =>
    ys.map((y) => (
      <rect key={y} x={x} y={y} width={width} height="1.6" rx="0.8" className={LINE} />
    ));
  switch (layout) {
    case "ridge":
      return (
        <>
          <rect width="21" height="46" className="fill-sidebar" />
          <rect x="21" width="0.7" height="46" className="fill-border" />
          <rect x="3" y="7" width="15" height="5" rx="1.5" className="fill-primary" />
          {lines(3, 13, [16, 21, 26, 33, 38])}
        </>
      );
    case "vista":
      return (
        <>
          <rect width="8" height="46" className="fill-sidebar" />
          <rect x="8" width="0.7" height="46" className="fill-border" />
          <rect x="2" y="6" width="4" height="4" rx="1.2" className="fill-primary" />
          {[14, 19, 24, 29].map((y) => (
            <circle key={y} cx="4" cy={y} r="1.3" className="fill-foreground/35" />
          ))}
        </>
      );
    case "traverse":
      return (
        <>
          <rect width="7" height="46" className="fill-primary" />
          <rect x="7" width="17" height="46" className="fill-sidebar" />
          <rect x="24" width="0.7" height="46" className="fill-border" />
          {[8, 14, 20, 26].map((y) => (
            <circle key={y} cx="3.5" cy={y} r="1.3" className="fill-primary-foreground/80" />
          ))}
          {lines(10, 11, [9, 16, 23, 30, 37])}
        </>
      );
    case "drift":
      return (
        <>
          <rect
            x="2.5"
            y="2.5"
            width="20"
            height="41"
            rx="3"
            className="fill-sidebar stroke-border"
            strokeWidth="0.7"
          />
          <rect x="5" y="8" width="15" height="4.5" rx="1.5" className="fill-(--summit-soft)" />
          {[18, 25, 32, 38].map((y) => (
            <g key={y}>
              <circle cx="6.5" cy={y + 0.8} r="1.2" className="fill-primary/70" />
              <rect x="10" y={y} width="9" height="1.6" rx="0.8" className={LINE} />
            </g>
          ))}
        </>
      );
    case "horizon":
      return (
        <>
          <rect width="21" height="46" className="fill-sidebar" />
          <rect x="21" width="0.7" height="46" className="fill-border" />
          <rect
            x="2.5"
            y="5"
            width="16"
            height="7.5"
            rx="1.6"
            className="fill-card stroke-border"
            strokeWidth="0.7"
          />
          <rect x="4.2" y="6.9" width="3.7" height="3.7" rx="1" className="fill-primary" />
          <rect x="9.5" y="8" width="6.5" height="1.6" rx="0.8" className="fill-foreground/40" />
          {lines(3, 13, [18, 23, 28])}
          <rect x="3" y="39.5" width="15" height="1.8" rx="0.9" className="fill-primary/20" />
          <rect x="3" y="39.5" width="9" height="1.8" rx="0.9" className="fill-primary" />
        </>
      );
  }
}

const RIDGE_LOW = "M0 46V36l12 5 13-2 14-1 33-7v15z";
const RIDGE_HIGH = "M0 0h72v15l-13-4-12 5-14-4-12 3-21-6z";

function HomeDrawing({ layout }: { layout: SummitLayout }) {
  const composer = (x: number, y: number, width: number, height: number) => (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      rx="2.2"
      className="fill-card stroke-border"
      strokeWidth="0.7"
    />
  );
  switch (layout) {
    case "ridge":
      return (
        <>
          <path d={RIDGE_LOW} className="fill-primary/35" />
          {composer(33, 17, 29, 10)}
        </>
      );
    case "vista":
      return (
        <>
          <path d={RIDGE_LOW} className="fill-primary/35" />
          {composer(14, 14, 25, 12)}
          {[14, 18.5, 23].map((y) => (
            <rect key={y} x="45" y={y} width="21" height="1.6" rx="0.8" className={LINE} />
          ))}
        </>
      );
    case "traverse":
      return (
        <>
          <path d={RIDGE_LOW} className="fill-primary/35" />
          {composer(34, 13, 29, 9)}
          {[34, 44.3, 54.6].map((x) => (
            <rect
              key={x}
              x={x}
              y="25"
              width="8.4"
              height="3.4"
              rx="1.7"
              className="fill-primary/25"
            />
          ))}
        </>
      );
    case "drift":
      return (
        <>
          <path d={RIDGE_LOW} className="fill-primary/35" />
          {[32, 43, 54].map((x, index) => (
            <rect
              key={x}
              x={x}
              y="9"
              width="9.4"
              height="6.8"
              rx="1.5"
              className={index === 0 ? "fill-primary/70" : "fill-primary/22"}
            />
          ))}
          {composer(32, 19, 31.4, 9)}
        </>
      );
    case "horizon":
      return (
        <>
          <path d={RIDGE_HIGH} className="fill-primary/45" />
          {composer(28, 17, 38, 8)}
          {[30, 34.5, 39].map((y) => (
            <rect key={y} x="28" y={y} width="38" height="1.4" rx="0.7" className={LINE} />
          ))}
        </>
      );
  }
}

/** A small drawing of a layout, coloured by the live tokens so it matches the theme. */
export function LayoutThumbnail({ sidebar, home }: { sidebar: SummitLayout; home: SummitLayout }) {
  return (
    <svg
      viewBox="0 0 72 46"
      aria-hidden="true"
      className="block h-auto w-full rounded-[5px] ring-1 ring-border"
    >
      <rect width="72" height="46" className="fill-background" />
      <HomeDrawing layout={home} />
      <SidebarDrawing layout={sidebar} />
    </svg>
  );
}
