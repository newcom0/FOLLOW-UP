import { Sparkle } from "lucide-react";
import { useFmt } from "@/shared/lib/i18n";

/** Done by a person's AI assistant, not by their own hand: a small mark beside their name, with the key it used. */
export function ViaAi({ by }: { by: { via?: string; token_name?: string } }) {
  const { tr } = useFmt();
  if (by.via !== "mcp") return null;
  return (
    <span
      title={by.token_name ? tr(`بمفتاح «${by.token_name}»`, `With the key "${by.token_name}"`) : undefined}
      className="inline-flex shrink-0 items-center gap-1 rounded-[5px] border border-line px-1.5 text-[11px] leading-[1.15rem] font-medium text-accent-ink"
    >
      <Sparkle size={10} aria-hidden="true" />
      {tr("عبر الذكاء الاصطناعي", "via AI")}
      {by.token_name && <bdi className="max-w-[10rem] truncate font-normal text-muted">{by.token_name}</bdi>}
    </span>
  );
}
