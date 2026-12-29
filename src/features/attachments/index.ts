// The attachments feature's front door: other parts of the app import only from here.
export { attachmentsApi, type AttachmentsApi } from "./api";
export { AttachmentsPanel } from "./components/attachments-panel";
export { FileLink } from "./components/file-link";
export { ImageViewer, type ViewerImage } from "./components/image-viewer";
export { MONO, TextViewer } from "./components/text-viewer";
export { FilePicker, MAX_COMMENT_FILES, MAX_NOTE_FILES, MAX_TASK_FILES, NoteFiles, OwnerFiles, uploadFiles } from "./components/note-files";
export { ACCEPT, fileProblem, isImage, isPdf, isTextFile, READ_LETTERS, MAX_FILE_BYTES, MAX_VOICE_BYTES, MAX_VOICE_SECONDS, sizeText, VOICE_PEAKS, voiceProblem } from "./rules";
export { ProjectFilesPage } from "./pages/project-files-page";
export type * from "./types";
