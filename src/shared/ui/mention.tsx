import Link from "next/link";
import type { User } from "@/shared/api/types";
import { personHref } from "@/shared/lib/access";
import { useManagedProjects } from "@/shared/lib/managed-projects";
import { useSession } from "@/shared/lib/session";

const CHIP = "rounded bg-accent-soft px-0.5 font-medium text-accent-ink";

/**
 * "@name" in a chat message or a task comment. It opens the person's page when the reader may open it (personHref),
 * else it stays coloured text. `projects`: the projects around it (a department manager's links need them).
 */
export function Mention({ name, people, projects }: { name: string; people: Map<number, User>; projects?: { pm_id: number; member_ids: number[] }[] }) {
  const viewer = useSession()?.user;
  const managed = useManagedProjects();
  const person = [...people.values()].find((p) => p.name === name || p.name_en === name);
  const href = viewer && person ? personHref(viewer, person, projects ?? managed) : undefined;
  if (!href) return <span className={CHIP}>@{name}</span>;
  return (
    <Link href={href} className={`${CHIP} hover:underline`}>
      @{name}
    </Link>
  );
}
