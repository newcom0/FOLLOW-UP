/**
 * A file's name as people should read it. Some phones hand the browser a file whose name is written in web-address
 * code ("%D8%AA%D9%82%D9%8A%D9%8A%D9%85.pdf" for "تقييم.pdf"), mostly files saved from WhatsApp or a download on
 * Android (19 December 2026: a request's attachment showed as "%D8%AA%D9%82%D9%8A…"). This turns it back into
 * letters. A name that has no such code, or whose code is broken, or that would turn into a folder path, is kept.
 */
export function readableName(name: string): string {
  if (!/%[0-9a-f]{2}/i.test(name)) return name;
  try {
    const decoded = decodeURIComponent(name);
    return /[/\\]/.test(decoded) || !decoded.trim() ? name : decoded;
  } catch {
    return name;
  }
}

/** The same file with its readable name, so the server keeps the name people see (the file itself is not copied). */
export function withReadableName(file: File): File {
  const name = readableName(file.name);
  return name === file.name ? file : new File([file], name, { type: file.type, lastModified: file.lastModified });
}
