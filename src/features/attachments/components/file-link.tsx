import { useState } from "react";
import { fetchPdf } from "@/shared/lib/pdf-read";
import { renewUrl } from "@/shared/lib/stable-url";
import { PdfWindow } from "@/shared/ui";
import { isPdf } from "../rules";
import type { Attachment } from "../types";

/**
 * A file's link. A PDF opens in a window of the site, where a button downloads it (24 December 2026); any other file
 * downloads at once. `url` and `name`: when the page uses another address or a more readable name than the file's own;
 * `heading`: what the window is called, when it isn't the file's name (a report's title).
 */
export function FileLink({
  file,
  url = file.url,
  name = file.name,
  heading = name,
  onClick,
  children,
  ...rest
}: { file: Pick<Attachment, "url" | "name" | "mime">; url?: string; name?: string; heading?: string } & Omit<React.ComponentProps<"a">, "href" | "download">) {
  const [open, setOpen] = useState(false);
  const pdf = isPdf(file);
  const load = async (signal: AbortSignal) => {
    try {
      return { file: await fetchPdf(url, signal) };
    } catch (e) {
      if (!signal.aborted) renewUrl(url); // the chat keeps a file's first link: let it take the fresh one
      throw e;
    }
  };
  return (
    <>
      <a
        {...rest}
        href={url}
        download={name}
        aria-haspopup={pdf ? "dialog" : undefined}
        onClick={(e) => {
          onClick?.(e);
          // Ctrl, ⌘ or Shift: the browser's own way (a new tab or window), as on any link.
          if (!pdf || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
          e.preventDefault();
          setOpen(true);
        }}
      >
        {children}
      </a>
      {open && <PdfWindow title={heading} fileName={name} href={url} load={load} onClose={() => setOpen(false)} />}
    </>
  );
}
