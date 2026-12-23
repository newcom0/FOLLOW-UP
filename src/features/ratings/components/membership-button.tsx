import { Bell, Eye, ImageIcon, Palette, Star } from "lucide-react";
import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { roleName } from "@/shared/lib/site";
import { earnsSpecial, isSpecial, SPECIAL_MEMBER } from "@/shared/lib/special";
import { useLoad } from "@/shared/lib/use-load";
import { cn } from "@/shared/lib/utils";
import { BadgeIcon, badgeOf, Dialog, Skeleton } from "@/shared/ui";
import { ratingsApi } from "../api";

/**
 * The special membership badge (Yasser, 14 December 2026): it shows whether you are a special member, and opens what it
 * is, what members get, and for an employee who isn't one yet, how to earn it, with their own stars so far. Since
 * TSK-1142 (17 December 2026) it is a small disc on the corner of your picture in the top bar, not a circle of its own;
 * its pressable area reaches a little past the disc outward (never over the picture, which opens the account menu). On a
 * touch screen it is 40 px: mostly under the disc, where nothing else is.
 */
export function MembershipButton() {
  const me = useUser();
  const { tr } = useFmt();
  const [open, setOpen] = useState(false);
  const member = isSpecial(me);
  const label = member ? tr("العضوية المميّزة: أنت عضو مميّز", "Special membership: you are a special member") : tr("العضوية المميّزة: لست عضواً مميّزاً بعد", "Special membership: not a member yet");

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={label}
        title={label}
        onClick={() => setOpen(true)}
        className={cn(
          "relative flex size-6 items-center justify-center rounded-full ring-2 ring-bg transition-transform before:absolute before:-start-2 before:-bottom-2 before:end-0 before:top-0 before:content-[''] pointer-coarse:before:-end-2 pointer-coarse:before:-bottom-4 hover:scale-110",
          member ? "bg-gradient-to-b from-[#fff3cf] to-[#e7bf6a] shadow-[0_1px_3px_rgb(120_80_10/0.35)] dark:from-[#5a4416] dark:to-[#2c210b]" : "bg-chip",
        )}
      >
        <BadgeIcon badge={member ? badgeOf(me) : "💎"} className={cn("size-3.5", !member && "opacity-45 grayscale")} />
      </button>
      {open && <MembershipDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function MembershipDialog({ onClose }: { onClose: () => void }) {
  const me = useUser();
  const { tr, lang } = useFmt();
  const member = isSpecial(me);
  const employee = me.role === "employee";

  const perks = [
    { Icon: Star, ar: "شارة بجانب اسمك في المحادثات، تختارها من بين ست عشرة شارة.", en: "A badge next to your name in the chat, picked from sixteen." },
    { Icon: ImageIcon, ar: "بانر خاص على بطاقتك، يراه من يضغط على اسمك أو صورتك.", en: "A banner of your own on your card, seen by whoever presses your name or picture." },
    { Icon: Eye, ar: "ترى من قرأ رسائلك ومن لم يقرأها بعد.", en: "See who has read your messages and who hasn't yet." },
    { Icon: Palette, ar: "سمتان جديدتان في المظهر: «أسود وذهب» و«شفق قطبي».", en: "Two more themes in Appearance: Onyx & gold, and Aurora." },
    { Icon: Bell, ar: "احتفال خاص بك عند حصولك على العضوية.", en: "A celebration of your own when you earn it." },
  ];

  return (
    <Dialog open onClose={onClose} title={tr("العضوية المميّزة", "Special membership")}>
      <div className="flex flex-col gap-5">
        {/* Where you stand. */}
        <div className={cn("flex items-center gap-4 rounded-2xl p-4", member ? "bg-gradient-to-l from-[#4c2a9e] to-[#7a55c9] text-white" : "border border-dashed border-line-strong bg-card-2")}>
          <span className={cn("flex size-14 shrink-0 items-center justify-center rounded-full", member ? "bg-white/15 ring-2 ring-[#e7bf6a]" : "bg-chip")}>
            <BadgeIcon badge={member ? badgeOf(me) : "💎"} className={cn("size-8", !member && "opacity-45 grayscale")} />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="text-lg font-semibold">{member ? tr("أنت عضو مميّز", "You are a special member") : tr("لست عضواً مميّزاً بعد", "You're not a special member yet")}</p>
            <p className={cn("text-sm", member ? "text-white/85" : "text-muted")}>
              {member
                ? employee
                  ? tr(`لأن زملاءك قيّموك بـ ${SPECIAL_MEMBER.stars} نجوم أو أكثر. أحسنت!`, `Because your colleagues rate you ${SPECIAL_MEMBER.stars} stars or more. Well done!`)
                  : tr(`العضوية لك دائماً بصفتك ${roleName(me, lang)}.`, `It is always yours as ${roleName(me, lang)}.`)
                : tr("هي لمن يتميّز في عمله. اقرأ أدناه كيف تحصل عليها.", "It's for people who stand out in their work. See below how to earn it.")}
            </p>
          </div>
        </div>

        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{tr("ما هو العضو المميّز؟", "What is a special member?")}</h3>
          <p className="text-sm leading-relaxed text-muted">
            {tr(
              `الموظف الذي يقيّمه زملاؤه بمتوسط ${SPECIAL_MEMBER.stars} نجوم أو أكثر يصبح عضواً مميّزاً. ومن هم فوق الموظف (قادة الفرق والمديرون ومسؤولة المتابعة) أعضاء مميّزون دائماً.`,
              `An employee whose colleagues rate them ${SPECIAL_MEMBER.stars} stars or more on average becomes a special member. Everyone above an employee (team leaders, managers, the monitoring officer) always is one.`,
            )}
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{member ? tr("ما لك الآن", "What you have") : tr("ما يحصل عليه العضو المميّز", "What special members get")}</h3>
          <ul className="flex flex-col gap-2">
            {perks.map(({ Icon, ar, en }) => (
              <li key={en} className="flex items-start gap-3 text-sm">
                <span className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg", member ? "bg-[#e7bf6a]/20 text-[#9a6b12] dark:text-[#f2d993]" : "bg-chip text-muted")}>
                  <Icon size={15} aria-hidden="true" />
                </span>
                <span className="pt-1">{tr(ar, en)}</span>
              </li>
            ))}
          </ul>
        </section>

        {!member && employee && <HowToEarn userId={me.id} />}
      </div>
    </Dialog>
  );
}

/** For an employee who isn't one yet: the rule, and their own stars so far (the ratings they may read: not private ones). */
function HowToEarn({ userId }: { userId: number }) {
  const { tr, num } = useFmt();
  const load = useLoad(() => ratingsApi.ratings({ type: "person", id: userId }), [userId]);
  const scores = (load.data?.items ?? []).map((r) => r.score);
  const average = scores.length ? Math.round((scores.reduce((s, x) => s + x, 0) / scores.length) * 10) / 10 : null;
  const more = Math.max(0, SPECIAL_MEMBER.ratings - scores.length);

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-card-2 p-4">
      <h3 className="text-sm font-semibold">{tr("كيف تحصل عليها؟", "How do you earn it?")}</h3>
      <ol className="flex list-decimal flex-col gap-1.5 ps-5 text-sm text-muted">
        <li>{tr("أتقن عملك وسلّم مهامك في موعدها، وساعد فريقك.", "Do your work well, deliver your tasks on time, and help your team.")}</li>
        <li>{tr("يقيّمك قائد فريقك ومدير مشروعك ومسؤولة المتابعة بالنجوم.", "Your team leader, your project's manager and the monitoring officer rate you with stars.")}</li>
        <li>
          {tr(
            `حين يصل متوسط تقييماتك إلى ${SPECIAL_MEMBER.stars} نجوم أو أكثر، من ${num(SPECIAL_MEMBER.ratings)} تقييمات على الأقل، تصبح عضواً مميّزاً تلقائياً.`,
            `When your ratings average ${SPECIAL_MEMBER.stars} stars or more, from ${SPECIAL_MEMBER.ratings} ratings at least, you become a special member on your own.`,
          )}
        </li>
      </ol>
      {!load.data && load.state.status !== "error" && <Skeleton className="h-12 rounded-xl" />}
      {load.data && (
        <div className="flex flex-col gap-2 rounded-xl bg-card p-3">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium">{tr("متوسطك الآن", "Your average now")}</span>
            <span className="tabular-nums">
              {average === null ? tr("لا تقييمات بعد", "No ratings yet") : tr(`${average} من 5 نجوم`, `${average} of 5 stars`)}
              <span className="text-muted"> · {tr(`${num(scores.length)} تقييم`, `${scores.length} ratings`)}</span>
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={tr("المتوسط نحو العضوية المميّزة", "Average toward special membership")}
            aria-valuemin={0}
            aria-valuemax={SPECIAL_MEMBER.stars}
            aria-valuenow={average ?? 0}
            className="h-2 overflow-hidden rounded-full bg-line"
          >
            <div className="h-full rounded-full bg-gradient-to-l from-[#e7bf6a] to-[#7a55c9]" style={{ width: `${Math.min(100, ((average ?? 0) / SPECIAL_MEMBER.stars) * 100)}%` }} />
          </div>
          <p className="text-xs text-muted">
            {average !== null && average >= SPECIAL_MEMBER.stars && more > 0
              ? tr(`متوسطك كافٍ. تحتاج ${num(SPECIAL_MEMBER.ratings)} تقييمات على الأقل (لديك ${num(scores.length)}).`, `Your average is enough. You need ${SPECIAL_MEMBER.ratings} ratings at least (you have ${scores.length}).`)
              : earnsSpecial(scores)
                ? tr("وصلت! ستظهر عضويتك حين تدخل من جديد.", "You made it! Your membership shows next time you come in.")
                : tr(`تحتاج متوسط ${SPECIAL_MEMBER.stars} نجوم${more ? `، من ${num(SPECIAL_MEMBER.ratings)} تقييمات على الأقل (لديك ${num(scores.length)})` : ""}.`, `You need an average of ${SPECIAL_MEMBER.stars} stars${more ? `, from ${SPECIAL_MEMBER.ratings} ratings at least (you have ${scores.length})` : ""}.`)}
          </p>
        </div>
      )}
    </section>
  );
}
