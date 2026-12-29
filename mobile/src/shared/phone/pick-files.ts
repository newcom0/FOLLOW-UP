// What <input type="file"> does on a phone: a small sheet asks where the file is (the camera, the photos, the files, a picture
// that was copied: a phone has no Ctrl+V), by what the input accepts, and the chosen ones come back as the website's own Files. Nobody chose: an empty list, and no message,
// as in the browser. Whether a file is allowed (its kind, its size) is said by the page that asked, in its own words.
import * as Documents from "expo-document-picker";
import * as Pictures from "expo-image-picker";
import { Camera, ClipboardPaste, FolderOpen, Images, Settings, Video } from "lucide-react-native";
import { Linking } from "react-native";
import { readClipboardPictures } from "@/shared/lib/paste-files";
import { ask, done, said, type Choice } from "./ask";
import { clipboard } from "./clipboard-pictures";
import { endingOf, fileFromUri, typeOfName } from "./files";

export interface PickOptions {
  /** As the input has it: "image/png,image/*,.pdf". Empty: anything. */
  accept?: string;
  multiple?: boolean;
  /** `capture="environment"` or "user": straight to the camera. */
  capture?: boolean | string;
}

/** What an accept list lets in. A picture that never moves can come from the camera; a GIF alone can't. */
export function kindsOf(accept = "") {
  const all = accept.toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  const types = all.map((s) => (s.startsWith(".") ? typeOfName(`x${s}`) : s));
  const any = !all.length || all.includes("*/*");
  const photos = any || types.some((t) => /^image\/(\*|jpe?g|png|webp|heic)$/.test(t));
  const pictures = photos || types.some((t) => t.startsWith("image/"));
  const videos = any || types.some((t) => t.startsWith("video/"));
  /** Only pictures and films: the list of files can hide the rest. */
  const onlyMedia = !any && types.every((t) => /^(image|video|audio)\//.test(t));
  return { any, photos, pictures, videos, onlyMedia, types: [...new Set(types.filter(Boolean))] };
}

/** "photo-2026-12-28-141205.jpg": what the camera made has only a number for a name. */
const stamp = (kind: string, type: string, no = 0) => {
  const d = new Date(), two = (n: number) => String(n).padStart(2, "0");
  return `${kind}-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}${no ? `-${no + 1}` : ""}.${endingOf(type) || "jpg"}`;
};
const fromPictures = async ({ assets }: Pictures.ImagePickerResult, taken?: "photo" | "video"): Promise<File[]> =>
  Promise.all(
    (assets ?? []).map((a, i) => {
      const type = a.mimeType ?? typeOfName(a.fileName ?? a.uri) ?? "";
      // Android often gives a chosen photo only a number for a name ("39.jpg").
      const called = !taken && a.fileName && !/^\d+\.\w+$/.test(a.fileName) ? a.fileName : stamp(taken ?? (a.type === "video" ? "video" : "photo"), type, i);
      return fileFromUri(a.uri, called, type);
    }),
  );

async function fromCamera(kind: "photo" | "video"): Promise<File[]> {
  const may = await Pictures.requestCameraPermissionsAsync();
  if (!may.granted) {
    const note = said("ليس للتطبيق إذن باستعمال الكاميرا. اسمح به من إعدادات الهاتف، أو اختر ملفاً موجوداً.", "The app may not use the camera. Allow it in the phone's settings, or choose a file that is there already.");
    // Asked and refused for good: only the phone's settings can change it now.
    if (may.canAskAgain) return done(note, "danger"), [];
    const to = await ask({ title: said("الكاميرا غير مسموحة", "The camera is not allowed"), note, choices: [{ key: "settings", icon: Settings, label: said("افتح إعدادات التطبيق", "Open the app's settings") }] });
    if (to) void Linking.openSettings();
    return [];
  }
  return fromPictures(await Pictures.launchCameraAsync({ mediaTypes: [kind === "photo" ? "images" : "videos"], quality: 1, exif: false }), kind);
}
const fromPhotos = async (kinds: ReturnType<typeof kindsOf>, multiple: boolean) =>
  fromPictures(
    await Pictures.launchImageLibraryAsync({
      mediaTypes: [...(kinds.pictures ? ["images" as const] : []), ...(kinds.videos ? ["videos" as const] : [])],
      allowsMultipleSelection: multiple,
      orderedSelection: multiple,
      // As they are: made again they would lose their quality, and a GIF its movement.
      quality: 1,
      exif: false,
    }),
  );
async function fromFiles(kinds: ReturnType<typeof kindsOf>, multiple: boolean): Promise<File[]> {
  // The phone hides a file whose kind it doesn't know, and it often doesn't know a CSV or a Word file that came in a
  // message. So only pictures and films are asked for by kind.
  const it = await Documents.getDocumentAsync({ type: kinds.onlyMedia ? kinds.types : "*/*", multiple, copyToCacheDirectory: true });
  return Promise.all((it.assets ?? []).map((a) => fileFromUri(a.uri, a.name, typeOfName(a.name) || a.mimeType)));
}

/** Asks for files, and gives them; an empty list when nothing was chosen. */
export async function pickFiles({ accept, multiple = false, capture }: PickOptions = {}): Promise<File[]> {
  const kinds = kindsOf(accept);
  const copied = kinds.photos && !capture && (await clipboard.hasPicture().catch(() => false));
  const choices: Choice[] = [
    ...(copied ? [{ key: "paste", icon: ClipboardPaste, label: said("الصق الصورة المنسوخة", "Paste the copied picture") }] : []),
    ...(kinds.photos ? [{ key: "photo", icon: Camera, label: said("التقط صورة", "Take a photo") }] : []),
    ...(kinds.videos && !kinds.any ? [{ key: "video", icon: Video, label: said("صوّر فيديو", "Record a video") }] : []),
    ...(kinds.pictures || kinds.videos
      ? [{ key: "photos", icon: Images, label: kinds.pictures && kinds.videos ? said("من الصور والفيديو", "From your photos and videos") : kinds.videos ? said("من مقاطع الفيديو", "From your videos") : said("من الصور", "From your photos") }]
      : []),
    { key: "file", icon: FolderOpen, label: said("من الملفات", "From your files") },
  ];
  let from: string | null = "file";
  if (capture && (kinds.photos || kinds.videos)) from = kinds.photos ? "photo" : "video";
  else if (choices.length > 1) {
    const answer = await ask({ title: multiple ? said("أضف ملفات", "Add files") : said("اختر ملفاً", "Choose a file"), choices });
    from = answer === undefined ? "file" : answer;
  }
  try {
    if (from === "photo" || from === "video") return await fromCamera(from);
    if (from === "paste") return await readClipboardPictures();
    if (from === "photos") return await fromPhotos(kinds, multiple);
    if (from === "file") return await fromFiles(kinds, multiple);
  } catch {
    done(said("تعذّر فتح الملف. حاول مرة أخرى، أو اختر ملفاً آخر.", "The file couldn't be opened. Try again, or choose another."), "danger");
  }
  return [];
}
