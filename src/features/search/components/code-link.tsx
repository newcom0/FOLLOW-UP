import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CodeRef } from "@/shared/lib/codes";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { useToast } from "@/shared/ui";
import { searchApi } from "../api";

const HREF = { task: "/tasks/", bug: "/bugs/", project: "/projects/" } as const;

/**
 * A code written in a message or a comment ("TSK-104"): pressing it opens that task, bug or project. The text holds only
 * the code, so the quick search (GET /search, which already finds codes and checks who may see what) gives its page.
 * Something the reader may not see, or that doesn't exist, says so instead of opening a wrong page.
 */
export function CodeLink({ code, kind, className }: CodeRef & { className?: string }) {
  const { tr } = useFmt();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const go = async () => {
    setBusy(true);
    try {
      const { hits } = await searchApi.search(code);
      const hit = hits.find((h) => h.kind === kind && h.code?.toUpperCase() === code);
      if (hit) router.push(HREF[kind] + hit.id);
      else toast(tr(`لا يوجد ${code}، أو ليس لك أن تراه.`, `${code} doesn't exist, or isn't yours to see.`), "info");
    } catch {
      toast(tr(`تعذّر فتح ${code} الآن.`, `Couldn't open ${code} right now.`), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={go}
      disabled={busy}
      dir="ltr"
      title={tr(`افتح ${code}`, `Open ${code}`)}
      className={cn("inline rounded font-medium text-accent-ink underline decoration-accent/40 underline-offset-2 hover:decoration-accent disabled:opacity-60", busy && "cursor-progress", className)}
    >
      {code}
    </button>
  );
}
