import Link from "next/link";
import { BRAND } from "@/shared/lib/brand";
import { useFmt } from "@/shared/lib/i18n";
import { NodesMark } from "@/shared/ui";

/** The Nodes mark and the platform's name, on the sign-in page. Links to the home page. */
export function Logo() {
  const { tr } = useFmt();
  return (
    // No prefetch: on the sign-in page it downloaded the whole signed-in app while the page was still loading (the page
    // does it itself when the person starts to sign in), and inside the app the home page is already there.
    <Link href="/" prefetch={false} className="flex items-center gap-2.5 rounded-full pe-2">
      <NodesMark size={40} />
      <span className="text-base font-semibold whitespace-nowrap">{tr(BRAND.ar, BRAND.en)}</span>
    </Link>
  );
}
