// The pictures and videos in an announcement: what may be added, and how they are laid out and counted. Plain functions, for
// the form, the pages, the map and the demo backend (tests/unit/announcement-media.test.ts).
import { arN, enN, W } from "@/shared/lib/count-words";
import type { Announcement, Media } from "./types";

type Tr = (ar: string, en: string) => string;

/** `video`: the most that gets through to the server in one piece (the project's video has the same limit). */
export const MEDIA_LIMITS = { most: 10, picture: 50 * 1024 * 1024, video: 95 * 1024 * 1024 } as const;

/** What can be added, by the file's ending: what each browser and phone can show. */
const KINDS: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime",
};
/** For the file chooser: the endings, and the videos' kinds, so that a phone offers its camera for them too. */
export const MEDIA_ACCEPT = [...Object.keys(KINDS).map((e) => `.${e}`), "video/mp4", "video/webm", "video/quicktime"].join(",");

/** What a file is, by its ending, or by what the browser says it is when it has none; undefined: not one of these. */
export function mediaKind(file: { name: string; type?: string }): string | undefined {
  const ending = /\.([^.]+)$/.exec(file.name)?.[1].toLowerCase();
  if (ending) return KINDS[ending];
  const type = file.type?.split(";")[0];
  return Object.values(KINDS).find((k) => k === type);
}
export const isVideo = (m: Pick<Media, "mime">) => m.mime.startsWith("video/");

/** Why a file can't be added; null: it can. */
export function mediaProblem(file: { name: string; type?: string; size: number }): "type" | "empty" | "big" | null {
  const mime = mediaKind(file);
  if (!mime) return "type";
  if (!file.size) return "empty";
  return file.size > (isVideo({ mime }) ? MEDIA_LIMITS.video : MEDIA_LIMITS.picture) ? "big" : null;
}

/** Can the server keep them? It then sends `media` in every announcement, empty where there is none. */
export const canHaveMedia = (list: Pick<Announcement, "media">[]) => list.some((a) => a.media !== undefined);

/** "صورتان"، "3 صور وفيديو واحد": what comes with the words; undefined: nothing does. */
export function mediaNote(a: Pick<Announcement, "media">, tr: Tr) {
  const videos = a.media?.filter(isVideo).length ?? 0, pictures = (a.media?.length ?? 0) - videos;
  if (!pictures && !videos) return undefined;
  const parts = [pictures ? tr(arN(pictures, W.picture), enN(pictures, W.picture)) : "", videos ? tr(arN(videos, W.video), enN(videos, W.video)) : ""];
  return parts.filter(Boolean).join(tr(" و", " and "));
}

/**
 * Which of them take the whole width, in two columns: every video, and the first of an odd number of pictures that stand
 * together, so that no place beside one stays empty.
 */
export function wholeWidth(media: Pick<Media, "mime">[]): boolean[] {
  const whole = media.map(isVideo);
  for (let from = 0; from < media.length; ) {
    let to = from;
    while (to < media.length && !isVideo(media[to])) to++;
    if ((to - from) % 2) whole[from] = true;
    from = to + 1;
  }
  return whole;
}

/** The picture that stands for it in a small place (a circle of the map). */
export const pictureOf = (a: Pick<Announcement, "media">) => a.media?.find((m) => !isVideo(m));
