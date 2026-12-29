import { Forward, MessageSquareReply, Reply } from "lucide-react";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { Button } from "@/shared/ui";
import { answerWaits, canReturnAnswer, canTriageRequests } from "../rules";
import type { MonitorNote } from "../types";
import type { RequestMode } from "./request-dialog";

/** Whether the monitoring officer has anything to do on this request now (else no buttons). */
export const hasRequestButtons = (user: Parameters<typeof canTriageRequests>[0], note: MonitorNote) => canTriageRequests(user) && (note.triage === "pending" || canReturnAnswer(user, note));

/**
 * What the monitoring officer may do with a request now: send it to the CEO or answer it herself while it waits for her;
 * send the CEO's answer to the person who asked once there is one. The same buttons on the monitoring page and on
 * "employee requests" (Yasser, 23 December 2026: "the button is on another page"), and in a request's window on the map
 * (`big`). `onPick` opens RequestDialog.
 */
export function RequestButtons({ note, big, onPick }: { note: MonitorNote; big?: boolean; onPick: (mode: RequestMode) => void }) {
  const { tr } = useFmt();
  const user = useUser();
  if (!hasRequestButtons(user, note)) return null;
  const size = big ? "md" : "sm";
  const icon = big ? 15 : 14;
  if (note.triage === "pending") {
    return (
      <>
        <Button size={size} className="pointer-coarse:h-10" variant="secondary" pill onClick={() => onPick("answer")}>
          <MessageSquareReply size={icon} aria-hidden="true" />
          {tr("أجب بنفسك", "Answer yourself")}
        </Button>
        <Button size={size} className="pointer-coarse:h-10" pill onClick={() => onPick("forward")}>
          <Forward size={icon} aria-hidden="true" className="rtl:-scale-x-100" />
          {tr("أرسل إلى المدير التنفيذي", "Send to the CEO")}
        </Button>
      </>
    );
  }
  // An answer that waits is the main thing to do; a comment left out of an answer already sent may still be sent.
  const waits = answerWaits(note);
  return (
    <Button size={size} className="pointer-coarse:h-10" variant={waits ? "primary" : "secondary"} pill onClick={() => onPick("return")}>
      <Reply size={icon} aria-hidden="true" className="rtl:-scale-x-100" />
      {!waits
        ? tr("أرسل تعليقاً للمدير التنفيذي إلى صاحب الطلب", "Send a comment of the CEO's to the person who asked")
        : note.returned_at
          ? tr("أرسل الرد الجديد إلى صاحب الطلب", "Send the new answer to the person who asked")
          : tr("أرسل الرد إلى صاحب الطلب", "Send the answer to the person who asked")}
    </Button>
  );
}
