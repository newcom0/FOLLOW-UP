import { FolderCheck } from "lucide-react";
import { useState } from "react";
import { canMakeActive, makeActive, notActiveText, PROJECT_STATE, projectsApi, type ProjectSummary } from "@/features/projects";
import { useFmt } from "@/shared/lib/i18n";
import { arN, enN, W } from "@/shared/lib/count-words";
import { setPresence, usePresence } from "@/shared/lib/presence";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { Button, Dialog, errorText, Pill, usePaged, useToast, WindowFoot } from "@/shared/ui";
import { presenceApi } from "../api";
import { mayWorkOn, saysToday } from "../rules";
import { saveToday } from "../save-today";
import { closeToday, openToday, useTodayOpen } from "../today-window";

/**
 * "What projects are you working on today" (Yasser, 27 December 2026): a button of the top bar, for everyone who is given
 * work. What they tick is on their profile card, on the project, and on the overview; it is asked anew every day.
 */
export function TodayProjects() {
  const { tr } = useFmt();
  const me = useUser();
  const now = usePresence();
  const open = useTodayOpen();
  if (!now || !saysToday(me)) return null;
  const count = now.me.project_ids?.length;
  const name = tr("مشاريعي اليوم", "My projects today");
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={count === undefined ? name : `${name}: ${count}`} title={tr("اختر المشاريع التي تعمل عليها اليوم", "Choose the projects you work on today")} onClick={openToday} className="design-open pm-today">
        <FolderCheck size={17} aria-hidden="true" />
        <span aria-hidden="true">{name}</span>
        {count !== undefined && (
          <b aria-hidden="true" className="num">
            {count}
          </b>
        )}
      </button>
      <Dialog open={open} onClose={closeToday} title={tr("على ماذا تعمل اليوم؟", "What are you working on today?")}>
        {open && <TodayForm chosen={now.me.project_ids} onDone={closeToday} />}
      </Dialog>
    </>
  );
}

function TodayForm({ chosen, onDone }: { chosen: number[] | null; onDone: () => void }) {
  const { tr, lang } = useFmt();
  const me = useUser();
  const toast = useToast();
  const { state, reload } = useLoad(() => projectsApi.projects());
  const [picked, setPicked] = useState(() => new Set(chosen ?? []));
  const [busy, setBusy] = useState(false);
  // Said in the window itself, where the person looks, and it stays until the next try.
  const [problem, setProblem] = useState("");
  // The ones the server refused that this person may make active.
  const [stuck, setStuck] = useState<ProjectSummary[]>([]);
  const mine = state.status === "ready" ? state.data.filter((p) => mayWorkOn(me, p)) : [];
  const { items, pager, top } = usePaged(mine, { size: 8, param: null, label: tr("صفحات مشاريعي", "My projects pages") });
  const nameOf = (p: ProjectSummary) => (lang === "en" && p.name_en ? p.name_en : p.name);

  const save = async (ids: ReadonlySet<number>) => {
    setBusy(true);
    setProblem("");
    setStuck([]);
    try {
      // A project that ended since is no longer there to choose.
      const { now, refused } = await saveToday(mine.filter((p) => ids.has(p.id)), presenceApi.setToday);
      if (now) setPresence(now);
      if (!refused.length) {
        toast(tr("حُفظت مشاريعك لهذا اليوم", "Your projects for today are saved"));
        return onDone();
      }
      const names = refused.map((p) => `«${nameOf(p)}»`).join(tr("، ", ", "));
      if (now) setPicked(new Set([...ids].filter((id) => !refused.some((p) => p.id === id))));
      const mineToFix = refused.filter((p) => canMakeActive(me, p));
      setStuck(mineToFix);
      setProblem(
        (now ? tr("حُفظت مشاريعك النشطة. ", "Your active projects are saved. ") : "") +
          tr(`لم يقبل الخادم ${names} لأنه غير نشط عنده بعد. `, `The server didn't take ${names}: it is not active there yet. `) +
          (mineToFix.length === refused.length
            ? ""
            : tr("على مسؤول المشروع أن يفتح إعداداته، ويختار الحالة «نشط»، ثم يحفظ.", "Whoever leads the project opens its settings, chooses the state “Active” and saves.")),
      );
    } catch (e) {
      setProblem(errorText(e, tr));
    }
    setBusy(false);
  };

  /** Makes the refused ones active, then saves them with the rest. */
  const activate = async () => {
    setBusy(true);
    try {
      for (const p of stuck) await makeActive(p.id);
    } catch (e) {
      setProblem(notActiveText(e, tr));
      return setBusy(false);
    }
    await save(new Set([...picked, ...stuck.map((p) => p.id)]));
  };

  if (state.status === "loading") return <p className="py-6 text-center text-sm text-muted">{tr("تُحمَّل مشاريعك…", "Loading your projects…")}</p>;
  if (state.status === "error")
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-sm">
        <p className="text-danger">{errorText(state.error, tr)}</p>
        <Button variant="secondary" onClick={reload}>
          {tr("أعد المحاولة", "Try again")}
        </Button>
      </div>
    );
  if (!mine.length) return <p className="py-6 text-center text-sm text-muted">{tr("لست في مشروع مفتوح بعد. حين تُضاف إلى مشروع يظهر هنا.", "You are not in an open project yet. When you are added to one, it shows here.")}</p>;

  return (
    <form
      id="today-projects"
      className="win-stack"
      onSubmit={(e) => {
        e.preventDefault();
        void save(picked);
      }}
    >
      <p className="text-sm text-muted">{tr("يراها فريقك وإدارتك، وتبدأ من جديد كل يوم.", "Your team and your managers see it, and it starts again every day.")}</p>
      <fieldset>
        <legend className="sr-only">{tr("مشاريعي المفتوحة", "My open projects")}</legend>
        <ul ref={top} className="pm-picks">
          {items.map((p) => (
            <li key={p.id}>
              <label>
                <input
                  type="checkbox"
                  className="size-5 accent-(--accent)"
                  checked={picked.has(p.id)}
                  onChange={(e) => {
                    const next = new Set(picked);
                    if (e.target.checked) next.add(p.id);
                    else next.delete(p.id);
                    setPicked(next);
                  }}
                />
                <span dir="auto" className="min-w-0 flex-1 font-medium">
                  {nameOf(p)}
                </span>
                {p.state !== "active" && <Pill tone={PROJECT_STATE[p.state].tone}>{tr(PROJECT_STATE[p.state].ar, PROJECT_STATE[p.state].en)}</Pill>}
                <span className="text-xs text-muted">{tr(`${arN(p.tasks_total - p.tasks_done, W.task)} مفتوحة`, `${enN(p.tasks_total - p.tasks_done, W.task)} open`)}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      {pager}
      {problem && (
        <p role="alert" className="text-sm leading-relaxed font-medium text-danger">
          {problem}
        </p>
      )}
      {stuck.length > 0 && (
        <Button variant="secondary" className="self-start" disabled={busy} onClick={() => void activate()}>
          {stuck.length > 1 ? tr("فعّلها واحفظها لليوم", "Make them active and save them for today") : tr("فعّله واحفظه لليوم", "Make it active and save it for today")}
        </Button>
      )}
      <WindowFoot>
        <Button type="submit" form="today-projects" disabled={busy}>
          {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("احفظ", "Save")}
        </Button>
      </WindowFoot>
    </form>
  );
}
