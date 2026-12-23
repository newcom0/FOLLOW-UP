import { Forward, MessageSquareReply, Reply, Send, Users } from "lucide-react";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { Button, errorText, useToast } from "@/shared/ui";
import { monitoringApi } from "../api";
import { canReturnAnswer, canSendToCeo, canShareNote, canTriageRequests } from "../rules";
import type { MonitorNote } from "../types";
import { RequestDialog, type RequestMode } from "./request-dialog";
import { ShareDialog } from "./share-dialog";

/**
 * What the monitoring officer does with an open note. A request: answers it herself, sends it on to the CEO, or sends
 * the CEO's answer to the person who asked. Her own note: sends it to the CEO or to other people. `start`: which of a
 * request's windows is open at first (her notification's button asks for one).
 */
export function NoteActions({ note, people, start, onClosed }: { note: MonitorNote; people: User[]; start?: RequestMode; onClosed?: () => void }) {
  const { tr } = useFmt();
  const user = useUser();
  const toast = useToast();
  const [mode, setMode] = useState<RequestMode | null>(start ?? null);
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);
  const nothing = () => {};

  if (note.kind === "request") {
    const back = canReturnAnswer(user, note);
    const waiting = note.triage === "pending" && canTriageRequests(user);
    return (
      <>
        {back && (
          <Button onClick={() => setMode("return")}>
            <Reply size={15} aria-hidden="true" className="rtl:-scale-x-100" />
            {note.returned_at ? tr("أرسل الرد الجديد إلى صاحبه", "Send the new answer to them") : tr("أرسل الرد إلى صاحب الطلب", "Send the answer to who asked")}
          </Button>
        )}
        {waiting && (
          <>
            <Button onClick={() => setMode("answer")}>
              <MessageSquareReply size={15} aria-hidden="true" />
              {tr("أجب بنفسك", "Answer yourself")}
            </Button>
            <Button variant="secondary" onClick={() => setMode("forward")}>
              <Forward size={15} aria-hidden="true" className="rtl:-scale-x-100" />
              {tr("أرسله إلى المدير التنفيذي", "Send to the CEO")}
            </Button>
          </>
        )}
        <RequestDialog
          // Once it is sent there is nothing more to send: the window goes with the button.
          note={mode && (mode === "return" ? back : waiting) ? note : null}
          mode={mode ?? "answer"}
          keep
          onClose={() => {
            setMode(null);
            onClosed?.();
          }}
          onDone={nothing}
        />
      </>
    );
  }

  const send = async () => {
    setBusy(true);
    try {
      await monitoringApi.send(note.id);
      toast(tr("أُرسلت إلى المدير التنفيذي.", "Sent to the CEO."));
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {canSendToCeo(user, note) && note.ceo_state !== "done" && (
        <Button variant={note.sent_at ? "secondary" : "primary"} disabled={busy} onClick={send}>
          <Send size={15} aria-hidden="true" />
          {note.sent_at ? tr("أرسلها مرة أخرى", "Send again") : tr("أرسلها إلى المدير التنفيذي", "Send to the CEO")}
        </Button>
      )}
      {canShareNote(user, note) && (
        <Button variant="secondary" onClick={() => setSharing(true)}>
          <Users size={15} aria-hidden="true" />
          {tr("أرسلها إلى آخرين", "Send to others")}
        </Button>
      )}
      <ShareDialog note={sharing ? note : null} people={people} me={user.id} onClose={() => setSharing(false)} onDone={nothing} />
    </>
  );
}
