// The website joins its class names with clsx and tailwind-merge. Here the words go to shared/theme/tw.ts, where a later
// word wins over an earlier one by itself.
export type ClassValue = string | number | bigint | boolean | null | undefined | ClassValue[] | Record<string, unknown>;
export function clsx(...parts: ClassValue[]): string {
  return parts
    .flat(Infinity as 1)
    .flatMap((p) => (!p || p === true ? [] : typeof p === "object" ? Object.entries(p).flatMap(([k, on]) => (on ? [k] : [])) : [String(p)]))
    .join(" ");
}
export default clsx;
export const twMerge = (s: string) => s;
