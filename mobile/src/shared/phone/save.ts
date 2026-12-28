// What a download is on a phone. A file the site made, or one from the server, is offered three ways: opened in the phone's
// app for it, sent to another app (messages, mail, a printer), or kept in a folder. The folder is chosen once and
// remembered. The website's own `<a download>` and shared/lib/save-file.ts lead here (./install-files.ts).
import { Directory, File as DiskFile } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { ExternalLink, FolderDown, FolderPen, Share2 } from "lucide-react-native";
import { Platform } from "react-native";
import { ask, done, said, working } from "./ask";
import { blobAt, blobOf, fileFromUri, isLocal, newPlace, safeName, typeOfName, uriOf } from "./files";

const FOLDER = "p3.save-folder";
/** Where the phone's list of folders opens. Its own start is a place that Android lets no app write in. */
const START = Platform.OS === "android" ? "content://com.android.externalstorage.documents/document/primary%3ADocuments" : undefined;

const sizeWords = (bytes: number) => {
  const [n, ar, en] = bytes >= 1048576 ? [bytes / 1048576, "م.ب", "MB"] : bytes >= 1024 ? [bytes / 1024, "ك.ب", "KB"] : [bytes, "بايت", "B"];
  return `${n >= 10 || en === "B" ? Math.round(n) : n.toFixed(1)} ${said(ar, en)}`;
};
const typeOf = (name: string, blob?: Blob) => blob?.type.split(";")[0] || typeOfName(name) || "application/octet-stream";

/**
 * Opens a file in the phone's own app for it (a PDF reader, the gallery…). False when no app here can: then the person is
 * offered to send it or keep it.
 */
export async function openFile(it: Blob | string, name?: string): Promise<boolean> {
  const blob = typeof it === "string" ? await blobAt(it) : it;
  const uri = await uriOf(blob, name), type = typeOf(uri, blob), file = new DiskFile(uri);
  try {
    if (await file.canPreview({ mimeType: type })) {
      await file.preview({ mimeType: type, title: name });
      return true;
    }
  } catch {
    // The app that said it can didn't.
  }
  return false;
}

/** The phone's own list of apps to send a file to. */
export async function shareFile(it: Blob | string, name?: string) {
  const blob = typeof it === "string" ? await blobAt(it) : it;
  await Sharing.shareAsync(await uriOf(blob, name), { mimeType: typeOf(name ?? "", blob), dialogTitle: name });
}

/** Keeps the file in the person's folder; asks for one the first time, or when the old one is gone. False: they chose none. */
async function keep(uri: string, name: string, type: string, another: boolean): Promise<string | false> {
  const put = async (folder: Directory) => {
    // The phone adds "(1)" by itself when the name is taken there.
    const to = folder.createFile(safeName(name, type), type);
    const all = await new DiskFile(uri).bytes();
    try {
      await to.write(all);
      if (to.size !== all.length) throw new Error("It is not all there.");
    } catch (e) {
      // No half of a file under its whole name.
      if (to.exists) to.delete();
      throw e;
    }
    return decoded(folder.uri);
  };
  const known = another ? null : localStorage.getItem(FOLDER);
  if (known) {
    try {
      return await put(new Directory(known));
    } catch {
      localStorage.removeItem(FOLDER); // moved, deleted, or no longer allowed
    }
  }
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync(START);
  } catch {
    return false;
  }
  localStorage.setItem(FOLDER, folder.uri);
  return put(folder);
}
const decoded = (s: string) => {
  try {
    return decodeURIComponent(s).split(/[/:]/).filter(Boolean).pop() ?? s;
  } catch {
    return s;
  }
};

/** Asks what to do with the file, and does it. */
export async function saveBlob(blob: Blob, name: string) {
  const type = typeOf(name, blob), uri = await uriOf(blob, name), shown = safeName(name, type);
  const folder = localStorage.getItem(FOLDER);
  const opens = await new DiskFile(uri).canPreview({ mimeType: type }).catch(() => false);
  const how = await ask({
    title: said("الملف جاهز", "The file is ready"),
    // The name keeps its own direction, then its size.
    note: `\u2068${shown}\u2069 · ${sizeWords(blob.size)}`,
    choices: [
      { key: "keep", icon: FolderDown, label: said("احفظه في الهاتف", "Save to the phone"), note: folder ? said(`في «${decoded(folder)}»`, `In "${decoded(folder)}"`) : said("تختار المجلد مرة واحدة", "You choose the folder once") },
      ...(folder ? [{ key: "other", icon: FolderPen, label: said("احفظه في مجلد آخر", "Save in another folder") }] : []),
      { key: "share", icon: Share2, label: said("أرسله أو اطبعه", "Send or print"), note: said("إلى تطبيق آخر في هاتفك", "To another app on your phone") },
      ...(opens ? [{ key: "open", icon: ExternalLink, label: said("افتحه", "Open it") }] : []),
    ],
  });
  try {
    // Nobody could be asked: the phone's own list of apps can do most of it.
    if (how === "share" || how === undefined) await Sharing.shareAsync(uri, { mimeType: type, dialogTitle: shown });
    else if (how === "open" && !(await openFile(blob, name))) done(said("لا يوجد في هاتفك تطبيق يفتح هذا الملف.", "No app on your phone opens this file."), "danger");
    else if (how === "keep" || how === "other") {
      const where = await keep(uri, name, type, how === "other");
      if (where) done(said(`حُفظ الملف في «${where}»`, `Saved in "${where}"`));
    }
  } catch {
    done(said("تعذّر حفظ الملف. ربما لا توجد مساحة كافية، أو أن المجلد لا يقبل الملفات.", "The file couldn't be saved. The phone may be full, or the folder doesn't take files."), "danger");
  }
}

/**
 * `<a href download>`: the file at an address, offered as above. One of this app's own is taken before the address is given
 * back; one from the server is brought first, with its progress.
 */
export function saveFrom(href: string, name = "") {
  const own = blobOf(href);
  const called = name || decoded(href.split(/[?#]/)[0].split("/").pop() || "file");
  if (own) return void saveBlob(own, name || (own as File).name || "file");
  if (isLocal(href)) return void blobAt(href).then((blob) => saveBlob(blob, called), () => done(said("تعذّر فتح الملف.", "The file couldn't be opened."), "danger"));
  void bring(href, called).then(
    (file) => file && saveBlob(file, called),
    () => done(said("تعذّر تنزيل الملف. ربما انقطع الاتصال، أو انتهت صلاحية رابطه. حدّث الصفحة وأعد المحاولة.", "The file couldn't be downloaded. The connection may have dropped, or its link ran out. Refresh and try again."), "danger"),
  );
}
/** A file from the server, straight to the phone's disk; null when it was stopped. */
export async function bring(url: string, name: string): Promise<File | null> {
  const stop = new AbortController();
  const sheet = working(said("جارٍ تنزيل الملف…", "Downloading the file…"), `\u2068${name}\u2069`, () => stop.abort());
  try {
    let last = 0;
    const file = await DiskFile.downloadFileAsync(url, newPlace(safeName(name)), {
      idempotent: true,
      signal: stop.signal,
      onProgress: ({ bytesWritten, totalBytes }) => {
        const at = totalBytes > 0 ? bytesWritten / totalBytes : 0;
        if (at - last < 0.02 && at < 1) return;
        last = at;
        sheet.at(at);
      },
    });
    sheet.close();
    return await fileFromUri(file.uri, name);
  } catch (e) {
    if (stop.signal.aborted) return null;
    sheet.close();
    throw e;
  }
}

/** Opens a file in the phone's app for it; without one, offers to keep it or send it. */
export async function openOrSave(blob: Blob, name: string) {
  if (!(await openFile(blob, name))) await saveBlob(blob, name);
}
