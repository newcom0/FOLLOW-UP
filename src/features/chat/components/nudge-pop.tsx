import { X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Avatar, Button, IconButton } from "@/shared/ui";
import { nudgeWord } from "../nudge";
import type { ChatKey } from "../types";
import { NudgeRing } from "./nudge-ring";

/** A nudge that came just now. */
export interface Nudged {
  /** The message's id. */
  id: number;
  chat: ChatKey;
  from: User;
  emoji: string;
  /** Its chat is open in front of them: nothing to open, it only shows for a moment. */
  here: boolean;
}

/** The shake (app/chat.css, `nudge-shake`), and how long it shows over its own chat. */
const SHAKE_MS = 700;
const HERE_MS = 2600;

/** The window on top, which nothing outside it can be pressed over; else the page. */
const onTop = () => [...document.querySelectorAll("dialog:modal")].at(-1) ?? document.body;

/**
 * Someone nudged this person: the page shakes, and the emoji comes down on its line from the top of the screen, over
 * everything. It says who it is and opens the chat, and stays until it is answered or put away: they may have been
 * looking elsewhere. `key` it by the nudge's id, so the next one shakes again.
 */
export function NudgePop({ nudge, onOpen, onClose }: { nudge: Nudged; onOpen: () => void; onClose: () => void }) {
  const { tr, lang } = useFmt();
  const [host, setHost] = useState<Element>(onTop);
  const box = useRef<HTMLDivElement>(null);
  const name = lang === "en" && nudge.from.name_en ? nudge.from.name_en : nudge.from.name;
  const word = nudgeWord(nudge.emoji, tr);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-nudged", "");
    // A phone shakes too, where the browser can (not on an iPhone).
    navigator.vibrate?.([200, 80, 200, 80, 400]);
    const timer = setTimeout(() => root.removeAttribute("data-nudged"), SHAKE_MS);
    return () => {
      clearTimeout(timer);
      root.removeAttribute("data-nudged");
    };
  }, []);

  useEffect(() => {
    if (!nudge.here) return;
    const timer = setTimeout(onClose, HERE_MS);
    return () => clearTimeout(timer);
  }, [nudge.here, onClose]);

  // In the browser's top layer, over any window; and when the window it stands in closes, back on the page.
  useLayoutEffect(() => {
    const el = box.current;
    if (el && !el.matches(":popover-open")) el.showPopover?.();
    const move = () => setHost(onTop());
    host.addEventListener("close", move);
    return () => host.removeEventListener("close", move);
  }, [host]);

  return createPortal(
    <div ref={box} popover="manual" role="alert" data-here={nudge.here || undefined} className="nudge-pop print:hidden">
      <div className="nudge-drop">
        <i aria-hidden="true" />
        <NudgeRing emoji={nudge.emoji} className="is-big" />
        <b>{word}</b>
      </div>
      {nudge.here ? (
        <span className="sr-only">{tr(`تنبيه من ${name}`, `A nudge from ${name}`)}</span>
      ) : (
        <div className="nudge-from">
          <Avatar user={nudge.from} size="md" />
          <p>
            <span>{tr("تنبيه من", "A nudge from")}</span>
            <bdi>{name}</bdi>
          </p>
          <Button onClick={onOpen}>{tr("افتح المحادثة", "Open the chat")}</Button>
          <IconButton label={tr("أغلق التنبيه", "Close the nudge")} onClick={onClose} className="bg-transparent">
            <X size={18} aria-hidden="true" />
          </IconButton>
        </div>
      )}
    </div>,
    host,
  );
}
