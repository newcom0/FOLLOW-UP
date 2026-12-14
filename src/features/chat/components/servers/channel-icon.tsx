import { Hash, Lock, Volume2 } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import type { Channel } from "../../types";

/** A channel's sign before its name: # for text, a speaker for voice, with a small lock on a private one. */
export function ChannelIcon({ channel, size = 18, className }: { channel: Pick<Channel, "kind" | "private">; size?: number; className?: string }) {
  const Icon = channel.kind === "voice" ? Volume2 : Hash;
  return (
    <span aria-hidden="true" className={cn("relative inline-flex", className)}>
      <Icon size={size} />
      {channel.private && <Lock size={size * 0.5} strokeWidth={3} className="absolute -end-0.5 -top-0.5 rounded-full bg-inherit" />}
    </span>
  );
}
