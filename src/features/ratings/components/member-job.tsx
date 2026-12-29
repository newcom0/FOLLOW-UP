import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { adminApi, MEMBER_JOBS } from "@/features/admin";
import type { Role, User } from "@/shared/api/types";
import { ROLES } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { errorText, useToast } from "@/shared/ui";

/**
 * A team member's job, as a small menu on their card (21 December 2026, Yasser: "the CEO and the monitor enter the
 * team, choose a member, and change their role: team leader, department manager…, but not CEO"). Picking a job asks
 * once ("Make Sara a team leader?"), then saves it on the account (`PATCH /admin/users/:id { role }`).
 * It sits above the card's link, so pressing it doesn't open the person's page.
 */
export function MemberJob({ member, label, onChanged }: { member: User; label: string; onChanged: () => void }) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState<Role | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const name = lang === "en" && member.name_en ? member.name_en : member.name;
  const job = (r: Role) => tr(ROLES[r].ar, ROLES[r].en);

  // Closes when pressing outside it or Escape.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) close();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // this menu only, not the window under it
      close();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  function close() {
    setOpen(false);
    setAsking(null);
  }

  const save = async (role: Role) => {
    setBusy(true);
    try {
      await adminApi.updateUser(member.id, { role });
      toast(tr(`صار ${name} ${job(role)}.`, `${name} is now ${job(role)}.`));
      close();
      onChanged();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={box} className="relative z-10 self-start">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={tr(`غيّر وظيفة ${name} (الآن: ${label})`, `Change ${name}'s job (now: ${label})`)}
        onClick={() => (open ? close() : setOpen(true))}
        className="-ms-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted hover:bg-chip hover:text-text"
      >
        <span className="whitespace-nowrap">{label}</span>
        <ChevronDown size={12} aria-hidden="true" className={cn("shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div role="menu" aria-label={tr(`وظيفة ${name}`, `${name}'s job`)} className="absolute start-0 top-full z-20 mt-1 w-60 rounded-xl border border-line bg-card p-1 shadow-lg">
          {asking ? (
            <div className="flex flex-col gap-2 p-2 text-sm">
              <p>{tr(`تجعل ${name} ${job(asking)}؟`, `Make ${name} ${job(asking)}?`)}</p>
              {asking === "lead" && <p className="text-xs text-muted">{tr("لجعله قائد هذا الفريق اختره قائداً من «عدّل الفريق».", "To make them this team's leader, choose them in \"Edit team\".")}</p>}
              <div className="flex justify-end gap-1.5">
                <button type="button" onClick={() => setAsking(null)} className="rounded-md px-2 py-1 text-xs text-muted hover:bg-chip">
                  {tr("لا", "No")}
                </button>
                <button type="button" disabled={busy} onClick={() => save(asking)} className="rounded-md bg-accent px-2.5 py-1 text-xs font-semibold text-on-accent disabled:opacity-60">
                  {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("نعم، غيّرها", "Yes, change it")}
                </button>
              </div>
            </div>
          ) : (
            MEMBER_JOBS.map((r) => {
              const current = member.role === r && !member.custom_role;
              return (
                <button
                  key={r}
                  type="button"
                  role="menuitemradio"
                  aria-checked={current}
                  disabled={current}
                  onClick={() => setAsking(r)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-start text-sm hover:bg-chip disabled:cursor-default disabled:hover:bg-transparent"
                >
                  <span className={cn(current && "font-semibold")}>{job(r)}</span>
                  {current && <Check size={14} aria-hidden="true" className="text-accent-ink" />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
