import type { PresenceStatus } from "@/shared/lib/presence";
import { useStatusOf } from "@/shared/lib/presence";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";

/** What each status is called. */
export const PRESENCE: Record<PresenceStatus, { ar: string; en: string }> = {
  online: { ar: "متصل", en: "Online" },
  idle: { ar: "بعيد عن الجهاز", en: "Idle" },
  dnd: { ar: "عدم الإزعاج", en: "Do not disturb" },
  offline: { ar: "غير متصل", en: "Offline" },
};

// Four shapes, not only four colours: a full circle, a crescent, a circle with a line cut out, a ring.
const SHAPE: Record<PresenceStatus, string> = {
  online: "M5 0a5 5 0 1 1 0 10a5 5 0 1 1 0-10z",
  idle: "M5.49.02a5 5 0 1 1-5.47 5.47A3.9 3.9 0 0 0 5.49.02z",
  dnd: "M5 0a5 5 0 1 1 0 10a5 5 0 1 1 0-10zM3 3.9a1.1 1.1 0 0 0 0 2.2h4a1.1 1.1 0 0 0 0-2.2z",
  offline: "M5 0a5 5 0 1 1 0 10a5 5 0 1 1 0-10zM5 2.4a2.6 2.6 0 1 0 0 5.2a2.6 2.6 0 1 0 0-5.2z",
};

/** The mark by itself, as big as the text beside it. Its name is beside it or said by whoever draws it. */
export function PresenceShape({ status, className }: { status: PresenceStatus; className?: string }) {
  return (
    <svg viewBox="0 0 10 10" aria-hidden="true" data-status={status} className={cn("pm-shape", className)}>
      <path fillRule="evenodd" d={SHAPE[status]} />
    </svg>
  );
}

/** A person's status on the corner of their picture. Nothing while it isn't known. */
export function PresenceMark({ id, className }: { id: number; className?: string }) {
  const { tr } = useFmt();
  const status = useStatusOf(id);
  if (!status) return null;
  const name = tr(PRESENCE[status].ar, PRESENCE[status].en);
  return (
    <span role="img" aria-label={name} title={name} className={cn("pm", className)}>
      <PresenceShape status={status} />
    </span>
  );
}
