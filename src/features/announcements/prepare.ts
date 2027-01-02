// Before a picture or a video goes up: is it one, and how large is it in points. A photo is drawn again, smaller: a phone
// makes one of 5 to 12 MB, and everybody in the company would load it. Drawn again it has also lost where it was taken.
import type { MediaUpload } from "./api";
import { isVideo, mediaKind } from "./media";

/** The longer side, in points, and the size under which a picture that isn't a photo goes up as it is. */
const SIDE = 2400, LIGHT = 1.5 * 1024 * 1024;

/** Null: it can't be read, so it is broken or not what its name says. */
export async function prepare(file: File): Promise<MediaUpload | null> {
  const mime = mediaKind(file) ?? "";
  return isVideo({ mime }) ? measured(file) : drawn(file, mime);
}

async function drawn(file: File, mime: string): Promise<MediaUpload | null> {
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) return null;
  const { width, height } = picture, scale = Math.min(1, SIDE / Math.max(width, height));
  try {
    // A GIF would stop moving.
    if (mime === "image/gif" || (mime !== "image/jpeg" && scale === 1 && file.size <= LIGHT)) return { file, width, height };
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const pen = canvas.getContext("2d");
    if (!pen) return { file, width, height };
    pen.imageSmoothingQuality = "high";
    pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const make = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.88));
    let blob = await make("image/webp");
    // A browser that can't write WebP: a photo stays a photo, and what may be see-through stays so.
    if (blob?.type !== "image/webp") blob = await make(mime === "image/jpeg" ? "image/jpeg" : "image/png");
    if (!blob || (blob.size >= file.size && scale === 1 && mime !== "image/jpeg")) return { file, width, height };
    const ending = blob.type === "image/webp" ? "webp" : blob.type === "image/jpeg" ? "jpg" : "png";
    return { file: new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.${ending}`, { type: blob.type }), width: canvas.width, height: canvas.height };
  } finally {
    picture.close();
  }
}

/**
 * A video goes up as it is. The browser reads how large it is from the file's first bytes. One that it can't read (an
 * iPhone's, on many computers) goes up too: other people's browsers may play it, and the rest can download it.
 */
function measured(file: File) {
  return new Promise<MediaUpload>((done) => {
    const url = URL.createObjectURL(file), v = document.createElement("video");
    const end = (up: MediaUpload) => {
      clearTimeout(late);
      URL.revokeObjectURL(url);
      done(up);
    };
    const late = setTimeout(() => end({ file }), 8000);
    v.preload = "metadata";
    v.onloadedmetadata = () => end(v.videoWidth ? { file, width: v.videoWidth, height: v.videoHeight } : { file });
    v.onerror = () => end({ file });
    v.src = url;
  });
}
