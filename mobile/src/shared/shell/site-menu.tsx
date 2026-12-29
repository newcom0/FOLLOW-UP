// The website's right-click menu, as a phone has it. What is held (a project, a task, a track, a picture, a link to
// another site) shows what can be done with it in a list from the bottom. What a browser's menu has besides (back, reload,
// a new tab, the page's address) has no place in an app, so where nothing else is left a long press stays a press.
import { ExternalLink, Image as ImageIcon, Link2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { onHeld } from "@/html/events";
import { copyImage } from "@/shared/lib/clipboard";
import { useFmt } from "@/shared/lib/i18n";
import type { MenuItem } from "@/shared/lib/menu-items";
import { pick } from "@/shared/phone/haptics";
import { heldItems } from "@/shared/phone/held";
import { menu } from "@/shared/phone/pickers";
import { showToast } from "@/shared/ui/toast";

export { projectIn } from "@web/shared/shell/site-menu";

/** The name of what is held. A card has it in a part whose words choose their own direction; a plain link is all name. */
const nameOf = (el: Element | null) => {
  const said = (el?.querySelector('[dir="auto"]')?.textContent || el?.getAttribute("aria-label") || el?.textContent || "").replace(/\s+/g, " ").trim();
  return said.length <= 120 ? said : "";
};

export function SiteMenu() {
  const { tr } = useFmt();
  const router = useRouter();
  useEffect(
    () =>
      onHeld((el) => {
        const link = el.closest("a"), img = el.closest("img"), card = el.closest<HTMLElement>("[data-project]");
        const href = link?.getAttribute("href") || null, url = href ? new URL(href, location.href) : null, inside = url?.origin === location.origin;
        const items: MenuItem[] = [];
        if (url && !inside)
          items.push(
            { key: "open", label: tr("افتح الرابط", "Open the link"), icon: ExternalLink, run: () => void window.open(url.href, "_blank", "noopener") },
            { key: "copy-link", label: tr("انسخ الرابط", "Copy the link"), icon: Link2, run: () => void navigator.clipboard.writeText(url.href).then(() => showToast(tr("نُسخ الرابط", "Link copied"))) },
          );
        else items.push(...heldItems(tr, { to: href, el, project: Number(card?.dataset.project) || undefined }));
        const src = img?.getAttribute("src");
        if (src)
          items.push({
            key: "copy-img",
            label: tr("انسخ الصورة", "Copy the picture"),
            icon: ImageIcon,
            run: () =>
              copyImage(src).then(
                () => showToast(tr("نُسخت الصورة", "Picture copied")),
                () => showToast(tr("تعذّر نسخ الصورة", "Couldn't copy the picture"), "danger"),
              ),
          });
        if (!items.length) return false;
        pick();
        if (inside && href) items.unshift({ key: "open", label: tr("افتح", "Open"), icon: ExternalLink, run: () => router.push(href) });
        void menu({ title: nameOf(link ?? el.closest("[data-task], [data-track]")) || nameOf(card?.querySelector("a") ?? null) || tr("خيارات", "Options"), items: items.map((i) => ({ label: i.label, icon: i.icon as never, onPress: () => void i.run() })) });
        return true;
      }),
    [router, tr],
  );
  return null;
}
