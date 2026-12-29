import { Star } from "lucide-react";
import Link from "next/link";
import { useFmt } from "@/shared/lib/i18n";
import { useMarkedProjects } from "@/shared/lib/marked-projects";

/** What the row needs of a project; the overview of the dashboard and the projects list both have it. */
interface Row {
  id: number;
  name: string;
  name_en?: string;
  /** How much of it is done (0–1). */
  ratio: number;
  late: number;
  end?: string | null;
}

/**
 * The projects this person made a priority, at the top of the dashboard (Yasser, 29 December 2026: "it should be both in
 * the map and in the dashboard, and it's called priority"): one node each, with how far it is and what is late. A press
 * opens it. Nothing at all while there are none.
 */
export function PriorityProjects({ projects }: { projects: Row[] }) {
  const { tr, lang, num, pct, day } = useFmt();
  const marks = useMarkedProjects();
  const mine = marks.map((id) => projects.find((p) => p.id === id)).filter((p): p is Row => !!p);
  if (!mine.length) return null;
  return (
    <section aria-labelledby="priority-title" className="pr-strip">
      <h2 id="priority-title">
        <span className="pr-sign" aria-hidden="true">
          <Star size={11} />
        </span>
        {tr("أولوياتك", "Your priorities")}
      </h2>
      <ul>
        {mine.map((p) => (
          <li key={p.id}>
            <Link href={`/projects/${p.id}`} className="pr-node">
              <span className="pr-disc num" data-late={p.late > 0 || undefined}>
                {pct(p.ratio)}
              </span>
              <span className="min-w-0">
                <bdi className="pr-name">{lang === "en" && p.name_en ? p.name_en : p.name}</bdi>
                <span className={p.late > 0 ? "text-danger" : undefined}>
                  {p.late > 0 ? tr(`مهام متأخرة: ${num(p.late)}`, `Late tasks: ${p.late}`) : p.end ? tr(`ينتهي ${day(p.end)}`, `Ends ${day(p.end)}`) : tr("بلا موعد نهائي", "No deadline")}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
