import {
  BotIcon,
  BriefcaseIcon,
  Code2Icon,
  CompassIcon,
  CpuIcon,
  DatabaseIcon,
  FlameIcon,
  FlaskConicalIcon,
  GlobeIcon,
  LayersIcon,
  LightbulbIcon,
  RocketIcon,
  ShieldIcon,
  SparklesIcon,
  TerminalIcon,
  WrenchIcon,
} from "lucide-react";

export const GROUP_COLOR_SWATCHES = [
  "#0284c7", // sky
  "#7c3aed", // violet
  "#059669", // emerald
  "#d97706", // amber
  "#e11d48", // rose
  "#0d9488", // teal
  "#4f46e5", // indigo
  "#ea580c", // orange
  "#db2777", // pink
  "#64748b", // slate
] as const;

export const GROUP_ICON_OPTIONS = [
  { id: "layers", label: "Layers", Icon: LayersIcon },
  { id: "rocket", label: "Launch", Icon: RocketIcon },
  { id: "sparkles", label: "Polish", Icon: SparklesIcon },
  { id: "code", label: "Code", Icon: Code2Icon },
  { id: "cpu", label: "Compute", Icon: CpuIcon },
  { id: "bot", label: "Agents", Icon: BotIcon },
  { id: "terminal", label: "Ops", Icon: TerminalIcon },
  { id: "globe", label: "Web", Icon: GlobeIcon },
  { id: "flask", label: "Lab", Icon: FlaskConicalIcon },
  { id: "database", label: "Data", Icon: DatabaseIcon },
  { id: "wrench", label: "Infra", Icon: WrenchIcon },
  { id: "shield", label: "Security", Icon: ShieldIcon },
  { id: "compass", label: "Research", Icon: CompassIcon },
  { id: "flame", label: "Hot", Icon: FlameIcon },
  { id: "briefcase", label: "Work", Icon: BriefcaseIcon },
  { id: "lightbulb", label: "Ideas", Icon: LightbulbIcon },
] as const;

const ICON_MAP = new Map<string, (typeof GROUP_ICON_OPTIONS)[number]["Icon"]>(
  GROUP_ICON_OPTIONS.map((item) => [item.id, item.Icon]),
);

export function GroupIcon({
  icon,
  className = "size-3.5",
}: {
  icon?: string | null;
  className?: string;
}) {
  if (!icon) return null;
  const Icon = ICON_MAP.get(icon);
  if (!Icon) return null;
  return <Icon className={className} />;
}
