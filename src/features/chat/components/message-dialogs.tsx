import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, LinkedText } from "@/shared/ui";
import type { Message } from "../types";
import { messageSummary } from "../voice";

/** How to delete: for me (it stays for the others), or for everyone, when I may (it shows as deleted). One or several. */
export function DeleteDialog({ list, forAll, onClose, onHide, onDelete }: { list: Message[]; forAll: boolean; onClose: () => void; onHide: () => void; onDelete: () => void }) {
  const { tr, num } = useFmt();
  const one = list.length === 1;
  return (
    <Dialog
      open
      onClose={onClose}
      title={one ? tr("حذف الرسالة", "Delete the message") : tr(`حذف الرسائل المحدّدة (${num(list.length)})`, `Delete ${list.length} messages`)}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button variant="secondary" onClick={onHide}>
            {tr("احذف عندي", "Delete for me")}
          </Button>
          {forAll && (
            <Button onClick={onDelete} className="bg-danger text-white hover:bg-danger/90">
              {tr("احذف للجميع", "Delete for everyone")}
            </Button>
          )}
        </>
      }
    >
      <p className="text-sm leading-relaxed text-muted">
        {forAll
          ? one
            ? tr(
                "«احذف عندي» يخفيها من محادثتك فقط. «احذف للجميع» يحذف نصها وملفاتها عند كل الأعضاء، وتبقى مكانها عبارة «حُذفت»، ولا يمكن التراجع عن ذلك.",
                "Delete for me hides it from your chat only. Delete for everyone removes its text and files for every member, leaving \"deleted\" in its place, and can't be undone.",
              )
            : tr(
                "«احذف عندي» يخفيها من محادثتك فقط. «احذف للجميع» يحذف نصوصها وملفاتها عند كل الأعضاء، ولا يمكن التراجع عن ذلك.",
                "Delete for me hides them from your chat only. Delete for everyone removes their text and files for every member, and can't be undone.",
              )
          : one
            ? tr("ستختفي الرسالة من محادثتك فقط، وتبقى عند الآخرين.", "The message goes from your chat only; the others still see it.")
            : tr("ستختفي الرسائل من محادثتك فقط، وتبقى عند الآخرين.", "The messages go from your chat only; the others still see them.")}
      </p>
    </Dialog>
  );
}

/** Pinning asks first: everyone in the chat sees a line about it. */
export function PinDialog({ m, people, onClose, onPin }: { m: Message; people: Map<number, User>; onClose: () => void; onPin: () => void }) {
  const { tr, lang } = useFmt();
  const who = people.get(m.author_id);
  return (
    <Dialog
      open
      onClose={onClose}
      title={tr("تثبيت الرسالة", "Pin the message")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={onPin}>{tr("ثبّتها", "Pin it")}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm leading-relaxed text-muted">
          {tr("ستظهر في قائمة الرسائل المثبّتة عند الجميع في هذه المحادثة، ويظهر سطر بأنك ثبّتها.", "It shows in the pinned messages for everyone in this chat, with a line saying you pinned it.")}
        </p>
        <blockquote className="rounded-xl border border-line bg-card-2 p-3 text-sm">
          <b className="font-semibold">{who ? (lang === "en" && who.name_en ? who.name_en : who.name) : "-"}</b>
          <p dir="auto" className="line-clamp-4 break-words whitespace-pre-wrap">
            <LinkedText text={messageSummary(m, tr)} />
          </p>
        </blockquote>
      </div>
    </Dialog>
  );
}
