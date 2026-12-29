import { cn } from "@/shared/lib/utils";
import { Emoji } from "@/shared/ui";

/** A nudge's emoji in its ring, with the marks of something that shakes on both its sides (app/chat.css). */
export function NudgeRing({ emoji, className }: { emoji: string; className?: string }) {
  return (
    <span className={cn("nudge-ring", className)}>
      <Emoji emoji={emoji} />
    </span>
  );
}
