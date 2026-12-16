import { ar, en, nameFor, type Topic } from "@plasmolens/i18n";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  ChartColumn,
  ChevronRight,
  ClipboardCheck,
  FileJson,
  FileSearch,
  Fingerprint,
  GraduationCap,
  Grid3X3,
  History,
  Images,
  LayoutGrid,
  Microscope,
  PanelsTopLeft,
  Presentation,
  QrCode,
  Radio,
  ScanSearch,
  Settings,
  ShieldCheck,
  Split,
  TreePine,
  Trophy,
  Video,
} from "lucide-react";
import { useTranslation } from "react-i18next";

export const groups = {
  inspect: ["microscope", "heatmap", "evidence", "trees"],
  experiment: ["replay", "stress", "compare", "discovery"],
  check: ["opinion", "audit", "queue", "passport"],
  learn: ["challenge", "academy", "live", "competition", "booth"],
} as const;
export const cellTools = new Set<string>([
  ...groups.inspect,
  "replay",
  "stress",
  "compare",
  "opinion",
  "audit",
  "passport",
]);
const icons = {
  microscope: Microscope,
  heatmap: Grid3X3,
  evidence: Fingerprint,
  trees: TreePine,
  replay: Video,
  stress: Activity,
  compare: Split,
  discovery: ChartColumn,
  opinion: FileSearch,
  audit: ShieldCheck,
  queue: ClipboardCheck,
  passport: FileJson,
  challenge: Trophy,
  academy: GraduationCap,
  live: Radio,
  competition: Presentation,
  booth: QrCode,
  settings: Settings,
  analyse: ScanSearch,
  demo: Images,
  batch: LayoutGrid,
  history: History,
  info: BookOpen,
  studio: PanelsTopLeft,
};
const pages = {
  analyse: "/analyse",
  demo: "/demo",
  batch: "/batch",
  history: "/history",
  info: "/model",
  studio: "/studio",
  live: "/live",
  booth: "/booth",
} as const;

export function ToolLink({ topic, id, guide = false }: { topic: Topic; id?: string; guide?: boolean }) {
  const { t, i18n } = useTranslation();
  const strings = i18n.language === "ar" ? ar : en;
  const Icon = icons[topic];
  const page = pages[topic as keyof typeof pages];
  const label = nameFor(topic, strings);
  const hint = guide
    ? t((topic === "history" || topic === "analyse" ? "directory." : "copilot.guide.") + topic)
    : t("lab." + topic + "Hint");
  const Indicator = page ? ArrowUpRight : ChevronRight;
  return (
    <Link
      to={page ?? "/studio"}
      search={page ? {} : { tool: topic, id: cellTools.has(topic) ? id : undefined }}
      data-tool={topic}
      className="press group flex min-w-0 items-center gap-3 rounded-control p-3 text-start hover:bg-accent/5"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-well bg-accent/10 text-accent">
        <Icon size={22} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <strong className="block font-semibold">{label}</strong>
        <span className="block text-footnote text-ink-2">{hint}</span>
      </span>
      <Indicator aria-hidden size={17} className="shrink-0 text-ink-2 group-hover:text-accent rtl:-scale-x-100" />
    </Link>
  );
}
