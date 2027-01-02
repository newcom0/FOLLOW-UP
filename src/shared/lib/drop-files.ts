import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * Lets files be dropped anywhere on the form this box is in. The form has a dashed ring while files are held over it
 * (styles.css, "file-drop"). Gives back whether they are. Off while `enabled` is false.
 */
export function useDropFiles(box: RefObject<HTMLElement | null>, take: (files: FileList) => void, enabled = true) {
  const [over, setOver] = useState(false);
  // The latest `take` is kept in a ref, so that the listeners, set once, never use old files.
  const latest = useRef(take);
  useEffect(() => {
    latest.current = take;
  });
  useEffect(() => {
    const form = box.current?.closest("form");
    if (!form || !enabled) return;
    const holdsFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");
    let depth = 0; // dragenter/dragleave fire for every child: count them, so the ring doesn't flicker
    const enter = (e: DragEvent) => {
      if (!holdsFiles(e)) return;
      depth++;
      setOver(true);
    };
    const leave = (e: DragEvent) => {
      if (!holdsFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setOver(false);
    };
    const overIt = (e: DragEvent) => {
      if (!holdsFiles(e)) return;
      e.preventDefault(); // allows the drop
      e.dataTransfer!.dropEffect = "copy";
    };
    const drop = (e: DragEvent) => {
      if (!holdsFiles(e)) return;
      e.preventDefault(); // the browser would open the file instead
      depth = 0;
      setOver(false);
      latest.current(e.dataTransfer!.files);
    };
    form.addEventListener("dragenter", enter);
    form.addEventListener("dragleave", leave);
    form.addEventListener("dragover", overIt);
    form.addEventListener("drop", drop);
    form.classList.add("file-drop");
    return () => {
      form.removeEventListener("dragenter", enter);
      form.removeEventListener("dragleave", leave);
      form.removeEventListener("dragover", overIt);
      form.removeEventListener("drop", drop);
      form.classList.remove("file-drop");
    };
  }, [box, enabled]);
  useEffect(() => {
    box.current?.closest("form")?.toggleAttribute("data-dropping", over);
  }, [box, over]);
  return over;
}
