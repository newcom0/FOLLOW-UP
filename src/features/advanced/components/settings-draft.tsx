// The advanced settings while they are being changed: ONE draft for all their parts, saved or undone together. The page
// (/advanced) and the Nodes map (a node for each part) both work on it, each with its own frame round the parts.
import { useEffect, useMemo, useState } from "react";
import { ApiError } from "@/shared/api";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { errorText, useToast } from "@/shared/ui";
import { advancedApi } from "../api";
import { changedRules, checkRules, diffRules, rulesOnTop } from "../rules";
import type { AdvancedData, AdvancedRules } from "../types";
import type { Ctx } from "./controls";
import { AnnouncePart } from "./part-announce";
import { useKeptDraft } from "./kept-draft";
import { HistoryPart } from "./part-history";
import { partOf, type PartKey } from "./part-links";
import { RolesPart } from "./part-roles";
import { FeaturesPart, NamesPart, SecurityPart, TasksPart, WorkPart } from "./parts-rules";
import { NotifyPart, PermissionsPart } from "./parts-tables";

/** `keep`: what was changed waits when this place is left (kept-draft.ts), and stays theirs when others saved meanwhile. */
export function useSettingsDraft({ keep = false }: { keep?: boolean } = {}) {
  const { tr } = useFmt();
  const toast = useToast();
  const load = useLoad(() => advancedApi.get());
  // The answer of the last save, shown until the page has loaded it again (no flash of the old values).
  const [fresh, setFresh] = useState<AdvancedData | null>(null);
  const [draft, setDraft] = useKeptDraft<AdvancedRules>("settings", keep);
  const [serverErr, setServerErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const data = fresh && (!load.data || (fresh.updated_at ?? "") > (load.data.updated_at ?? "")) ? fresh : load.data;
  const saved = data?.rules;
  // The same object until one of them changes: the map draws again only then.
  const r = useMemo(() => (saved && draft ? (keep ? rulesOnTop(saved, draft.from, draft.to) : draft.to) : saved), [saved, draft, keep]);
  // Changed back by hand, or somebody else saved the same: nothing waits any more.
  const over = keep && !!draft && !!saved && !!r && !diffRules(saved, r).length;
  useEffect(() => {
    if (over) setDraft(null);
  }, [over, setDraft]);
  if (!saved || !r) return { ready: false as const, load };

  const problems = checkRules(r);
  const errors: Record<string, string> = { ...Object.fromEntries(Object.entries(problems).map(([k, v]) => [k, tr(v.ar, v.en)])), ...serverErr };
  const pending = draft ? diffRules(saved, r) : [];

  const save = async () => {
    setBusy(true);
    try {
      const answer = await advancedApi.save(changedRules(r));
      setFresh(answer);
      setDraft(null);
      toast(tr("حُفظت الإعدادات، وتسري على الجميع الآن.", "Saved. It applies to everyone now."));
    } catch (e) {
      if (e instanceof ApiError && e.errors) setServerErr(e.errors);
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  return {
    ready: true as const,
    load,
    saved,
    /** The settings with what was changed and not saved yet. */
    r,
    errors,
    set: (patch: Partial<AdvancedRules>) => {
      setDraft({ from: saved, to: { ...r, ...patch } });
      setServerErr({});
    },
    /** How many settings wait to be saved, and in which parts. */
    pending: pending.length,
    pendingParts: new Set(pending.map((p) => partOf(p.key))),
    errorParts: [...new Set(Object.keys(errors).map(partOf))],
    busy,
    save,
    undo: () => {
      setDraft(null);
      setServerErr({});
    },
  };
}

export type SettingsDraft = Extract<ReturnType<typeof useSettingsDraft>, { ready: true }>;

/** One part's settings (every part but the home, which is only the page's). */
export function SettingsPanel({ part, draft }: { part: Exclude<PartKey, "home">; draft: SettingsDraft }) {
  const { tr } = useFmt();
  const c: Ctx = { r: draft.r, set: draft.set, errors: draft.errors, tr };
  switch (part) {
    case "work":
      return <WorkPart {...c} />;
    case "tasks":
      return <TasksPart {...c} />;
    case "permissions":
      return <PermissionsPart {...c} />;
    case "roles":
      return <RolesPart {...c} />;
    case "notify":
      return <NotifyPart {...c} />;
    case "features":
      return <FeaturesPart {...c} />;
    case "security":
      return <SecurityPart {...c} />;
    case "names":
      return <NamesPart {...c} />;
    case "announce":
      return <AnnouncePart {...c} />;
    case "history":
      return <HistoryPart saved={draft.saved} dirty={draft.pending > 0} />;
  }
}
