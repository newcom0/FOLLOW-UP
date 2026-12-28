// Pasting pictures. A phone's own "Paste" in a text field knows only words, so a picture that was copied is handed to the
// page from here, as the browser's "paste": first to the field and what it stands in (`onPaste`, the chat's box), then to
// the place that takes files (shared/lib/paste-files.ts). The website's rules stay the ones that decide.
import * as Clipboard from "expo-clipboard";
import { useEffect, useState } from "react";
import { makeEvent, send } from "@/html";
import { readClipboardPictures } from "@/shared/lib/paste-files";

/** Gives these to `el` as if they were pasted there; true: somebody took them. */
export function givePaste(el: unknown, files: File[], text = ""): boolean {
  const types = [...(files.length ? ["Files"] : []), ...(text ? ["text/plain"] : [])];
  const items = files.map((f) => ({ kind: "file", type: f.type, getAsFile: () => f }));
  const clipboardData = { files, items, types, getData: (type: string) => (type === "text/plain" || type === "text" ? text : "") };
  const e = makeEvent("paste", el, { clipboardData });
  send(el, "onPaste", e);
  if (!e.defaultPrevented) (document as unknown as { dispatchEvent(e: unknown): void }).dispatchEvent(e);
  return e.defaultPrevented;
}
/** The copied picture, pasted into `el` (the field with the cursor). False: there is none, or nobody there takes it. */
export async function pasteInto(el: unknown): Promise<boolean> {
  const files = await readClipboardPictures();
  return files.length > 0 && givePaste(el, files);
}

/** Whether a picture waits on the clipboard, for a "Paste the picture" button beside a field. Asked only while `on`. */
export function usePictureWaiting(on: boolean): boolean {
  const [waits, setWaits] = useState(false);
  useEffect(() => {
    if (!on) return;
    let here = true;
    // Asks for its kind only: the phone tells the person when an app reads what is in it.
    const look = () => void Clipboard.hasImageAsync().then((has) => here && setWaits(has), () => {});
    look();
    const sub = Clipboard.addClipboardListener(look);
    return () => {
      here = false;
      sub.remove();
    };
  }, [on]);
  return on && waits;
}
