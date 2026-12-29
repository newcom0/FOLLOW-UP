// `next/navigation` for the phone, over the app's own address (shared/phone/address.ts).
import { useMemo } from "react";
import * as address from "@/shared/phone/address";

const router = {
  push: (href: string, _?: { scroll?: boolean }) => address.push(href),
  // Signed out: nothing of before stays.
  replace: (href: string, _?: { scroll?: boolean }) => (/^\/login(\?|$)/.test(href) ? address.restart(href) : address.replace(href)),
  back: () => void address.back(),
  forward: () => void address.forward(),
  refresh: () => {},
  prefetch: (_: string) => {},
};
export const useRouter = () => router;
export const usePathname = () => address.usePlace().path;
export const useSearchParams = () => address.useSearch();
/** The parts of the address after "projects", "tasks"… by that name's singular are not used on the site: only `id` and `key`. */
export function useParams<T extends Record<string, string> = Record<string, string>>(): T {
  const { path } = address.usePlace();
  return useMemo(() => {
    let id = path.split("/")[2] ?? "";
    try {
      id = decodeURIComponent(id);
    } catch {
      // An address that was cut in the middle of a letter: no page has it.
    }
    return { id, key: id } as unknown as T;
  }, [path]);
}
