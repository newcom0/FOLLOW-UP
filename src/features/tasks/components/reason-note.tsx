import { Maximize2 } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar, Button, Dialog, PersonName } from "@/shared/ui";

/**
 * Why a task is blocked or cancelled, as a box that opens the whole reason in a window (21 December 2026, Yasser: "make
 * the stop reason clickable and pop up a page so we can read it as its writer arranged it"): its lines as written, who
 * wrote it and when. On a board card (`inCard`) the box is part of the card's link, so pressing it opens the window
 * and not the task, and never starts a drag.
 */
export function ReasonNote({ kind, text, code, by, at, inCard }: { kind: "blocked" | "cancelled"; text: string; code: string; by?: User; at?: string; inCard?: boolean }) {
  const { tr, dateTime, ago } = useFmt();
  const [open, setOpen] = useState(false);
  const label = kind === "blocked" ? tr("سبب التوقف", "Why it's blocked") : tr("سبب الإلغاء", "Why it was cancelled");

  const show = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOpen(true);
  };
  const body = (
    <>
      <b>{label}:</b> <span dir="auto">{text}</span>
      <Maximize2 size={inCard ? 11 : 13} aria-hidden="true" className="ms-1.5 inline-block -translate-y-px opacity-60" />
    </>
  );
  const box = cn("block w-full rounded-md bg-danger-soft text-start text-danger transition-colors hover:bg-danger/15 focus-visible:outline-2 focus-visible:outline-danger", inCard ? "line-clamp-3 px-2 py-1.5 text-xs leading-relaxed" : "line-clamp-4 rounded-xl px-4 py-3 text-sm");
  const name = tr(`${label}، اقرأه كاملاً`, `${label}, read it all`);

  return (
    <>
      {inCard ? (
        // Inside the card's link: a "button" that keeps the press for itself (a real <button> can't sit in a link).
        <span
          role="button"
          tabIndex={0}
          aria-label={name}
          title={tr("اضغط لقراءته كاملاً", "Press to read it all")}
          className={cn(box, "cursor-pointer")}
          onClick={show}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") show(e);
          }}
        >
          {body}
        </span>
      ) : (
        <button type="button" aria-label={name} className={box} onClick={show}>
          {body}
        </button>
      )}
      {open &&
        createPortal(
          // Outside the card in the page, and its presses kept here: they don't reach the card's link or its drag.
          // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- only stops presses from leaving the window
          <div onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <Dialog
              open
              onClose={() => setOpen(false)}
              title={`${label} · ${code}`}
              footer={
                <Button variant="secondary" onClick={() => setOpen(false)}>
                  {tr("أغلق", "Close")}
                </Button>
              }
            >
              <div className="flex flex-col gap-4">
                {(by || at) && (
                  <div className="flex items-center gap-2.5 text-sm">
                    {by && <Avatar user={by} size="sm" />}
                    <span className="flex flex-col">
                      {by && <PersonName person={by} className="font-medium" />}
                      {at && (
                        <time dateTime={at} title={dateTime(at)} className="text-xs text-muted">
                          {ago(at)}
                        </time>
                      )}
                    </span>
                  </div>
                )}
                {/* As its writer typed it: its lines and spaces kept. */}
                <p dir="auto" className="rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-[15px] leading-loose break-words whitespace-pre-wrap text-text select-text">
                  {text}
                </p>
              </div>
            </Dialog>
          </div>,
          document.body,
        )}
    </>
  );
}
