import Link from "next/link";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { chatTitle, isMuted } from "../rules";
import type { Conversation } from "../types";
import { messageSummary } from "../voice";

/** A small steady number from a chat's key, so each star keeps its own place and twinkle. */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/**
 * Where each chat's star sits (0–100 across and down): the newest chat in the middle, the older ones winding out
 * round it (a golden-angle spiral, nudged a little by each chat's key). With a chat open the stars gather on the
 * end side, out of the chat window's way (it opens on the start side).
 */
export function skyPlaces(keys: string[], narrow: boolean) {
  const n = Math.max(1, keys.length);
  return keys.map((key, i) => {
    const h = hash(key);
    const r = Math.sqrt((i + 0.6) / (n + 0.6));
    const a = i * 2.39996 + h * 0.9;
    const x = 0.5 + Math.cos(a) * r * 0.5;
    const y = 0.5 + Math.sin(a) * r * 0.5;
    const [x0, x1] = narrow ? [34, 70] : [6, 72];
    return { x: x0 + x * (x1 - x0), y: 12 + y * 74, h };
  });
}

/**
 * The person's chats as a sky of stars (the chat page on a computer, Yasser, 17 December 2026: "make the names like
 * stars"): each chat a star with its name beside it, the newest in the middle; its colour says its kind, a chat with
 * new messages burns brighter and shows how many. Stars of the same kind are joined by faint lines, like a
 * constellation. Each star is the chat's link (the same as the list's rows, with the last message for screen readers).
 */
export function ConversationSky({ list, people, me, active, narrow }: { list: Conversation[]; people: Map<number, User>; me: number; active?: string; narrow: boolean }) {
  const { tr, lang, num } = useFmt();
  const places = skyPlaces(
    list.map((c) => c.key),
    narrow,
  );
  // Each star joined to the nearest earlier star of its kind.
  const lines = list.flatMap((c, i) => {
    let best = -1;
    let bestD = Infinity;
    for (let j = 0; j < i; j++) {
      if (list[j].kind !== c.kind) continue;
      const d = Math.hypot(places[j].x - places[i].x, places[j].y - places[i].y);
      if (d < bestD) {
        bestD = d;
        best = j;
      }
    }
    return best >= 0 ? [{ a: places[best], b: places[i], key: `${list[best].key}-${c.key}` }] : [];
  });

  return (
    <div className="chat-sky relative min-h-0 flex-1">
      <svg aria-hidden="true" className="chat-sky-lines pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        {lines.map((l) => (
          <line key={l.key} x1={l.a.x} y1={l.a.y} x2={l.b.x} y2={l.b.y} vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      <ul>
        {list.map((c, i) => {
          const p = places[i];
          const title = chatTitle(c, people, me, lang);
          const last = c.last_message;
          const preview = last ? messageSummary(last, tr) : tr("لا رسائل بعد", "No messages yet");
          const on = c.key === active;
          return (
            <li key={c.key} className="chat-star-place" style={{ insetInlineStart: `${p.x}%`, top: `${p.y}%`, "--tw": `${2.4 + p.h * 3}s`, "--in": `${0.1 + i * 0.06}s` } as React.CSSProperties}>
              <Link
                href={`/chat/${c.key}`}
                aria-current={on ? "page" : undefined}
                data-kind={c.kind}
                data-unread={c.unread > 0 && !isMuted(c) ? "true" : undefined}
                className={cn("chat-star", on && "is-open")}
              >
                <span aria-hidden="true" className="chat-star-core" />
                <span dir="auto" className="chat-star-name">
                  {title}
                </span>
                {c.unread > 0 && (
                  <span className="chat-star-count">
                    {num(c.unread)}
                    <span className="sr-only">{tr(" رسائل جديدة", " new messages")}</span>
                  </span>
                )}
                <span className="sr-only">
                  {c.kind === "broadcast" ? tr(" (قناة بث)", " (broadcast channel)") : ""}
                  {isMuted(c) ? tr(" مكتومة", " Muted") : ""} — {preview}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
