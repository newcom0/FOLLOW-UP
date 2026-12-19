// File attachments of tasks and projects. Pages call `attachmentsApi`; the .env switch decides if it is the real server
// or the demo backend (./mock.ts). Both follow `AttachmentsApi`.
import { http, lazyApi } from "@/shared/api";
import { readableName, withReadableName } from "@/shared/lib/file-name";
import type { Attachment, AttachmentOwner, VoiceMeta } from "./types";

export interface AttachmentsApi {
  list(owner: AttachmentOwner): Promise<Attachment[]>;
  /**
   * Uploads one file. `onProgress` gets 0–1 while it uploads (the real server only; the demo is instant). `voice`: the
   * file is a chat voice message's recording (owner type "message" only), with its length and waveform.
   */
  upload(owner: AttachmentOwner, file: File, onProgress?: (ratio: number) => void, voice?: VoiceMeta): Promise<Attachment>;
  remove(id: number): Promise<void>;
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);
/** "/tasks/12/attachments", "/projects/3/attachments". */
const pathOf = (owner: AttachmentOwner) => `/${owner.type}s/${owner.id}/attachments`;

export const attachmentsHttp: AttachmentsApi = {
  list: (owner) => data(http.get<Attachment[]>(pathOf(owner))),
  upload: (owner, file, onProgress, voice) => {
    // A file goes as "multipart/form-data", the browser's way to send files (not JSON).
    const form = new FormData();
    form.append("file", file);
    // A voice message: its length and bars go beside the file, as one JSON text field.
    if (voice) form.append("voice", JSON.stringify(voice));
    return data(
      http.post<Attachment>(pathOf(owner), form, {
        onUploadProgress: (e) => onProgress?.(e.total ? e.loaded / e.total : 0),
      }),
    );
  },
  remove: (id) => data(http.delete<void>(`/attachments/${id}`)),
};

/**
 * Names written in web-address code ("%D8%AA%D9%82…", from some phones) are turned back into letters both ways: a new
 * file goes up with its readable name, and files saved before come back with it (shared/lib/file-name.ts).
 */
function readableNames(api: AttachmentsApi): AttachmentsApi {
  const readable = (a: Attachment): Attachment => ({ ...a, name: readableName(a.name) });
  return {
    list: (owner) => api.list(owner).then((list) => list.map(readable)),
    upload: (owner, file, onProgress, voice) => api.upload(owner, withReadableName(file), onProgress, voice).then(readable),
    remove: (id) => api.remove(id),
  };
}

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const attachmentsApi: AttachmentsApi = readableNames(
  process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => m.attachmentsMock)) : attachmentsHttp,
);
