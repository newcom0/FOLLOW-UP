import type { GalaxyMoon, MoonTone } from "@/shared/ui";
import { KIND } from "../components/note-dialog";
import { ceoComments } from "../rules";
import type { MonitorNote } from "../types";

type Fmt = { tr: (ar: string, en: string) => string; ago: (iso: string) => string };

/** A note's colour by its kind: reports blue, feedback green, problems red, requests violet. */
const KIND_TONE: Record<MonitorNote["kind"], number> = { report: 2, feedback: 5, problem: 1, request: 4 };

/** Where a note's moon takes you: its card on the page (each card's `id` is `note-<id>`). */
export const noteAnchor = (id: number) => `note-${id}`;

/**
 * The monitoring notes as small planets round their page's planet (Requests, the CEO's inbox, Monitoring): each is
 * named by its title, coloured by its kind, and opens its card on the page; on the mouse its card says its kind, where
 * it stands (new, seen, answered…), who wrote it and its first words. The page lists the same notes, so the moons
 * are quiet.
 */
export function noteMoons(notes: MonitorNote[], base: string | ((n: MonitorNote) => string), f: Fmt, opts: { authorOf?: (n: MonitorNote) => string | undefined; unread?: (n: MonitorNote) => boolean } = {}): GalaxyMoon[] {
  return notes.slice(0, 30).map((n) => {
    const kind = KIND[n.kind];
    const fresh = opts.unread?.(n) ?? n.ceo_state === "new";
    // An answer only in the comments is an answer too.
    const state: { text: string; tone: MoonTone } | null = n.ceo_reply || ceoComments(n).length
      ? { text: f.tr("وصل الرد", "Answered"), tone: "ok" }
      : n.triage === "pending"
        ? { text: f.tr("عند المتابعة", "With monitoring"), tone: "warn" }
        : n.ceo_state === "done"
          ? { text: f.tr("أُغلق", "Closed"), tone: "ok" }
          : n.ceo_state === "seen"
            ? { text: f.tr("شاهده المدير", "Seen by the CEO"), tone: "info" }
            : n.sent_at
              ? { text: f.tr("وصل المدير", "With the CEO"), tone: "info" }
              : null;
    const note = `${f.tr(kind.ar, kind.en)} · ${f.ago(n.created_at)}`;
    const words = n.body.replace(/\s+/g, " ").trim();
    const author = opts.authorOf?.(n);
    return {
      key: String(n.id),
      label: n.title,
      href: `${typeof base === "string" ? base : base(n)}#${noteAnchor(n.id)}`,
      tone: KIND_TONE[n.kind],
      note,
      badge: fresh ? 1 : undefined,
      card: {
        kicker: n.subject ? `${f.tr(kind.ar, kind.en)} · ${n.subject}` : f.tr(kind.ar, kind.en),
        chips: [
          ...(fresh ? [{ text: f.tr("جديد", "New"), tone: "info" as MoonTone }] : []),
          ...(state ? [state] : []),
          ...(n.tone ? [{ text: n.tone === "praise" ? f.tr("ثناء", "Praise") : f.tr("يحتاج تحسيناً", "To improve"), tone: (n.tone === "praise" ? "ok" : "warn") as MoonTone }] : []),
        ],
        rows: [
          ...(author ? [{ label: f.tr("من", "From"), value: author }] : []),
          { label: f.tr("كُتب", "Written"), value: f.ago(n.created_at) },
          ...(n.replied_at ? [{ label: f.tr("الرد", "Answered"), value: f.ago(n.replied_at), tone: "ok" as MoonTone }] : []),
        ],
        text: words ? (words.length > 170 ? `${words.slice(0, 170)}…` : words) : undefined,
      },
      hint: ` ${note}`,
    };
  });
}
