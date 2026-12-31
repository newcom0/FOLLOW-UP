import { useState } from "react";
import { takesWork } from "@/shared/lib/access";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button, WindowFoot } from "@/shared/ui";
import { projectsApi } from "../../api";
import { useSave } from "../../hooks/use-save";
import type { Project } from "../../types";
import { FormError } from "../form-error";
import { MemberPicker } from "../member-picker";

/**
 * Who works on the project. The department manager is always in. Someone with open tasks here can't be removed until
 * the tasks are given to another member (the server answers with who, and the message shows below).
 * A stopped account, or a system admin, still in the list is not offered by the picker and is not sent: the server
 * refuses a list with one of them in it, so every save failed (21 December 2026). They leave the project on the next
 * save, and a line says who. A deleted account is not a member any more (TSK-1240): it isn't shown at all.
 */
export function MembersTab({ project, people, onSaved }: { project: Project; people: User[]; onSaved?: () => void }) {
  const { tr, lang } = useFmt();
  const mayBeIn = (id: number) => people.some((u) => u.id === id && u.active && takesWork(u));
  const was = project.member_ids.filter((id) => !people.find((u) => u.id === id)?.deleted_at);
  const [ids, setIds] = useState(() => was.filter(mayBeIn));
  const gone = was.filter((id) => !mayBeIn(id) && id !== project.pm_id);
  const goneNames = gone.map((id) => people.find((u) => u.id === id)).map((u) => (u ? (lang === "en" && u.name_en ? u.name_en : u.name) : tr("حساب محذوف", "a deleted account")));
  const { busy, errors, formError, save } = useSave();
  const changed = ids.length !== was.length || ids.some((id) => !was.includes(id));

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <MemberPicker people={people} value={ids} onChange={setIds} locked={[project.pm_id]} error={errors.member_ids} />
      {gone.length > 0 && (
        <p className="text-[13px] text-muted">
          {tr(`يخرج من المشروع عند الحفظ (حساب موقوف أو مدير نظام): ${goneNames.join("، ")}.`, `Leaves the project when you save (a stopped account, or a system admin): ${goneNames.join(", ")}.`)}
        </p>
      )}
      <FormError text={formError} />
      <WindowFoot>
        <Button
          disabled={busy || !changed}
          onClick={async () => {
            // The server may not know the monitoring officer's right to this yet (docs/backend.md section 6).
            const change = () =>
              projectsApi.updateProject(project.id, { member_ids: ids }).catch((e: unknown) => {
                // Another refusal (the site is read only now) says it by itself.
                if (!(e instanceof ApiError) || e.status !== 403 || (e.code && e.code !== "FORBIDDEN")) throw e;
                throw new ApiError(403, tr("الخادم لا يسمح لك بتغيير أعضاء هذا المشروع بعد. يغيّرهم الآن مسؤوله أو المدير التنفيذي.", "The server doesn't let you change this project's members yet. For now its leader or the CEO does."), undefined, e.code);
              });
            if (await save(change, tr("حُفظ الأعضاء.", "Members saved."))) onSaved?.();
          }}
        >
          {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("احفظ الأعضاء", "Save members")}
        </Button>
      </WindowFoot>
    </div>
  );
}
