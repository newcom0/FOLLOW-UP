// The demo backend's special membership (shared/lib/special.ts, docs/backend.md section 21): worked out from the
// ratings each time a person is sent, like a real server would.
import type { User } from "@/shared/api/types";
import { earnsSpecial } from "@/shared/lib/special";
import { getDb } from "./db";

/** Everyone above an employee is one; an employee when their visible (not private) ratings average 4.6 stars or more. */
export function specialOf(person: Pick<User, "id" | "role">) {
  if (person.role !== "employee") return true;
  const scores = getDb()
    .ratings.filter((r) => r.subject_type === "person" && r.subject_id === person.id && !r.private)
    .map((r) => r.score);
  return earnsSpecial(scores);
}

/** The person as sent to the site, with `special_member`; the badge and banner only for a member. */
export function withSpecial<T extends User>(person: T): T {
  const special = specialOf(person);
  const { badge, banner, ...rest } = person;
  return (special ? { ...rest, special_member: true, badge, banner } : { ...rest, special_member: false }) as T;
}
