// The website's numbers, dates and texts; the sentences about a mouse and a keyboard are said as a phone says them.
import { makeFmt as website, type Fmt, type Lang } from "@web/shared/lib/format";
import { onPhone } from "@/shared/phone/say";

export * from "@web/shared/lib/format";

export function makeFmt(lang: Lang): Fmt {
  const fmt = website(lang);
  return { ...fmt, tr: (ar, en) => onPhone(fmt.tr(ar, en)) };
}
