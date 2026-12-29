import Link from "next/link";
import type { User } from "@/shared/api/types";
import { profileHref } from "@/shared/lib/people";

const CHIP = "rounded bg-accent-soft px-0.5 font-medium text-accent-ink";

/** "@name" in a chat message or a task comment: it opens the person's profile. A name we don't know stays coloured text. */
export function Mention({ name, people }: { name: string; people: Map<number, User> }) {
  const person = [...people.values()].find((p) => p.name === name || p.name_en === name);
  if (!person || person.deleted_at) return <span className={CHIP}>@{name}</span>;
  return (
    <Link href={profileHref(person.id)} prefetch={false} className={`${CHIP} hover:underline`}>
      @{name}
    </Link>
  );
}
