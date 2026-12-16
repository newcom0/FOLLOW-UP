// The words to show for a failed call: the server's own message (already in the person's language, it reads
// Accept-Language), or a clear one of ours when the server gave none.
import { ApiError, NETWORK_ERROR } from "@/shared/api/errors";
import type { Tr } from "../lib/i18n";

export function errorText(e: unknown, tr: Tr) {
  if (e instanceof ApiError) {
    if (e.status === NETWORK_ERROR) return tr("لا يوجد اتصال بالخادم. تأكّد من الإنترنت وحاول مرة أخرى.", "Can't reach the server. Check the internet and try again.");
    if (e.message) return e.message;
    if (e.status === 403) return tr("لا تملك صلاحية لهذا.", "You don't have access to this.");
  }
  return tr("حدث خطأ غير متوقع. حاول مرة أخرى.", "Something went wrong. Try again.");
}
