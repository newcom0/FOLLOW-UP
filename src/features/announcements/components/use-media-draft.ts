import { useEffect, useRef, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { withReadableName } from "@/shared/lib/file-name";
import { errorText } from "@/shared/ui";
import { announcementsApi } from "../api";
import { isVideo, MEDIA_LIMITS as L, mediaKind, mediaProblem } from "../media";
import { prepare } from "../prepare";
import type { Media } from "../types";

/** One picture or video in the form. */
export interface MediaItem {
  key: string;
  name: string;
  video: boolean;
  /** What is shown of it: the file on this computer, or what the server sent. */
  url: string;
  /** It is on the server. */
  media?: Media;
  /** 0–1 while it goes up. */
  sent: number;
  /** Why it didn't go up. */
  wrong?: string;
}
const itemOf = (m: Media): MediaItem => ({ key: `m${m.id}`, name: m.name, video: isVideo(m), url: m.url, media: m, sent: 1 });
const mb = (bytes: number) => bytes / 1024 / 1024;

/**
 * The pictures and videos in the announcement's form. Each goes up as soon as it is chosen, one after the other, while the
 * words are still being written; the form then sends only their ids. Closing the window (`open`) stops what is on its way.
 */
export function useMediaDraft(open: boolean) {
  const { tr } = useFmt();
  const [items, setItems] = useState<MediaItem[]>([]);
  const [problem, setProblem] = useState<string>();
  const files = useRef(new Map<string, { file: File; url: string; stop: AbortController }>());
  const line = useRef(Promise.resolve()), made = useRef(0);

  const change = (key: string, part: Partial<MediaItem>) => setItems((all) => all.map((i) => (i.key === key ? { ...i, ...part } : i)));
  const forget = (key: string) => {
    const f = files.current.get(key);
    if (!f) return;
    f.stop.abort();
    URL.revokeObjectURL(f.url);
    files.current.delete(key);
  };
  useEffect(() => {
    if (!open) return;
    const mine = files.current;
    return () => {
      for (const f of mine.values()) {
        f.stop.abort();
        URL.revokeObjectURL(f.url);
      }
      mine.clear();
    };
  }, [open]);

  const send = async (key: string) => {
    const f = files.current.get(key);
    if (!f) return; // taken out while it waited
    const { file, stop } = f;
    const up = await prepare(file).catch(() => null);
    if (stop.signal.aborted) return;
    if (!up) {
      forget(key);
      setItems((all) => all.filter((i) => i.key !== key));
      return setProblem(tr(`تعذّرت قراءة «${file.name}». جرّب ملفاً آخر.`, `'${file.name}' can't be read. Try another file.`));
    }
    try {
      const media = await announcementsApi.upload(up, (sent) => change(key, { sent }), stop.signal);
      if (!stop.signal.aborted) change(key, { media, sent: 1 });
    } catch (e) {
      if (!stop.signal.aborted) change(key, { wrong: errorText(e, tr) });
    }
  };
  const wait = (key: string) => void (line.current = line.current.then(() => send(key)));

  const add = (list: FileList | File[]) => {
    setProblem(undefined);
    const more: MediaItem[] = [];
    for (const given of Array.from(list)) {
      const file = withReadableName(given), why = mediaProblem(file), video = (mediaKind(file) ?? "").startsWith("video/");
      if (why) {
        const most = mb(video ? L.video : L.picture);
        setProblem(
          why === "type"
            ? tr(`«${file.name}»: أضف صوراً (PNG، JPG، GIF، WebP) أو فيديو (MP4، MOV، WebM).`, `'${file.name}': add pictures (PNG, JPG, GIF, WebP) or videos (MP4, MOV, WebM).`)
            : why === "empty"
              ? tr(`«${file.name}» فارغ.`, `'${file.name}' is empty.`)
              : tr(`«${file.name}» أكبر من ${most} ميغابايت.`, `'${file.name}' is over ${most} MB.`),
        );
        continue;
      }
      if (items.length + more.length >= L.most) {
        setProblem(tr(`${L.most} صور ومقاطع على الأكثر.`, `At most ${L.most} pictures and videos.`));
        break;
      }
      const key = `n${++made.current}`, url = URL.createObjectURL(file);
      files.current.set(key, { file, url, stop: new AbortController() });
      more.push({ key, name: file.name, video, url, sent: 0 });
    }
    if (!more.length) return;
    setItems((all) => [...all, ...more]);
    more.forEach((i) => wait(i.key));
  };

  const going = items.filter((i) => !i.media && !i.wrong);
  return {
    items,
    problem,
    add,
    remove: (key: string) => {
      forget(key);
      setProblem(undefined);
      setItems((all) => all.filter((i) => i.key !== key));
    },
    again: (key: string) => {
      change(key, { wrong: undefined, sent: 0 });
      wait(key);
    },
    /** As the window opens: with what the announcement has. */
    start: (media: Media[] = []) => {
      setItems(media.map(itemOf));
      setProblem(undefined);
    },
    /** How much of all of them has gone up, 0–1; null when none is on its way. */
    going: going.length ? items.reduce((n, i) => n + (i.media ? 1 : i.sent), 0) / items.length : null,
    failed: items.some((i) => i.wrong),
    ids: items.flatMap((i) => (i.media ? [i.media.id] : [])),
  };
}
export type MediaDraft = ReturnType<typeof useMediaDraft>;
