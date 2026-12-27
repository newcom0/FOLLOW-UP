import type { Tr } from "@/shared/lib/format";

/** How long a status lasts, in a word or two. */
export function lastWords(minutes: number | null, tr: Tr) {
  switch (minutes) {
    case 15:
      return tr("15 دقيقة", "15 min");
    case 60:
      return tr("ساعة", "1 hour");
    case 480:
      return tr("8 ساعات", "8 hours");
    case 1440:
      return tr("24 ساعة", "24 hours");
    default:
      return tr("حتى أغيّرها", "Until I change it");
  }
}
