"use client";

import { ArrowLeft, ArrowRight, ClipboardPaste, Copy, ExternalLink, Image as ImageIcon, Link2, RotateCw, Scissors, SquareArrowOutUpRight, Star, StarOff, TextSelect } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFmt } from "@/shared/lib/i18n";
import { flipMark, isMarked } from "@/shared/lib/marked-projects";
import { menuItemsFor, type MenuItem as Item } from "@/shared/lib/menu-items";
import { cn } from "@/shared/lib/utils";

/** What a link leads to on this site, for the menu's words ("Open the task"…), or null for any other place. */
function placeOf(href: string): "task" | "track" | "project" | "folder" | "person" | "team" | "chat" | null {
  try {
    const u = new URL(href, location.href);
    if (u.origin !== location.origin) return null;
    if (/^\/tasks\/[^/]+/.test(u.pathname)) return "task";
    if (/^\/projects\/[^/]+/.test(u.pathname) && u.searchParams.has("track")) return "track";
    if (/^\/projects\/[^/]+/.test(u.pathname) || u.searchParams.has("project")) return "project";
    if (u.pathname === "/" && u.searchParams.has("folder")) return "folder";
    if (/^\/(people|users)\/[^/]+/.test(u.pathname)) return "person";
    if (/^\/teams\/[^/]+/.test(u.pathname)) return "team";
    if (/^\/chat\/[^/]+/.test(u.pathname)) return "chat";
  } catch {
    /* not an address */
  }
  return null;
}

/** The project a link opens, itself and not a track or a task of it: the menu makes that one a priority. */
export function projectIn(href: string): number | null {
  try {
    const u = new URL(href, location.href);
    const id = u.origin === location.origin && !u.searchParams.has("track") ? /^\/projects\/(\d+)\/?$/.exec(u.pathname)?.[1] : undefined;
    return id ? Number(id) : null;
  } catch {
    return null;
  }
}

/** A link's address, also while its address is put aside under the mouse (see the hover part below). */
const hrefOf = (a: HTMLAnchorElement) => a.getAttribute("href") ?? a.dataset.href ?? "";

/**
 * The site's own right-click menu and links without the browser's address box (Yasser, 21 December 2026: "I want the
 * site to feel like a real site, not a prototype: when I right-click somewhere I don't want the browser's options; show
 * things related to the thing I pressed on. And when I hover on something it shows the address under, on the left, in
 * black; that is from the browser, I don't want it either").
 *
 * The menu: on a link (open, open in a new tab, copy the link; worded for a task, project, person, team or chat), on a
 * picture (copy it, open it), on a project (its link, its circle, its card, or its own page): make it a priority, on a
 * task and a track what the tasks feature adds (shared/lib/menu-items.ts), on chosen words (copy), in a text box (cut, copy, paste, select all), and always back, forward, reload and copy this page's address. Shift + right-click still opens the browser's own menu. Arrow keys move
 * in it, Escape or a click outside closes it.
 *
 * The address box: while the mouse is over a link, its address is put aside (`data-href`) so the browser has none to
 * show, and given back the moment it is pressed (any button) or the mouse leaves, so opening, new tabs and middle
 * clicks work as before. Keyboard users keep normal links (the browser shows the address for the link in focus).
 */
export function SiteMenu() {
  const { tr } = useFmt();
  const router = useRouter();
  const [menu, setMenu] = useState<{ x: number; y: number; items: Item[] } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const close = useCallback(() => setMenu(null), []);

  // The link addresses: put aside under the mouse, given back on press or leave.
  useEffect(() => {
    let held: HTMLAnchorElement | null = null;
    const hoverable = matchMedia("(hover: hover) and (pointer: fine)");
    const giveBack = () => {
      if (held && held.dataset.href !== undefined) {
        held.setAttribute("href", held.dataset.href);
        delete held.dataset.href;
        if (held.dataset.hrefRole) {
          held.removeAttribute("role");
          delete held.dataset.hrefRole;
        }
        if (held.dataset.hrefTab) {
          held.removeAttribute("tabindex");
          delete held.dataset.hrefTab;
        }
      }
      held = null;
    };
    const over = (e: PointerEvent) => {
      // Only a real mouse on a screen that has one (a phone shows no address box; its taps can come as "mouse").
      if (e.pointerType !== "mouse" || !hoverable.matches) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a === held) return;
      giveBack();
      held = a;
      // It must stay a place the keyboard can be: a window closed over it gives it the focus back while the mouse is on it.
      if (!a.hasAttribute("tabindex")) {
        a.tabIndex = 0;
        a.dataset.hrefTab = "1";
      }
      a.dataset.href = a.getAttribute("href")!;
      a.removeAttribute("href");
      // Without its address an <a> is no longer a link to screen readers: it stays one while the mouse is on it.
      if (!a.hasAttribute("role")) {
        a.setAttribute("role", "link");
        a.dataset.hrefRole = "1";
      }
    };
    const out = (e: PointerEvent) => {
      if (held && !held.contains(e.relatedTarget as Node | null)) giveBack();
    };
    // Before the browser and Next.js act on the press, the link has its address again.
    const press = () => giveBack();
    document.addEventListener("pointerover", over, true);
    document.addEventListener("pointerout", out, true);
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("keydown", press, true);
    window.addEventListener("blur", giveBack);
    return () => {
      giveBack();
      document.removeEventListener("pointerover", over, true);
      document.removeEventListener("pointerout", out, true);
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("keydown", press, true);
      window.removeEventListener("blur", giveBack);
    };
  }, []);

  // The menu itself.
  useEffect(() => {
    const copy = (text: string) => navigator.clipboard?.writeText(text).catch(() => {});
    const onMenu = (e: MouseEvent) => {
      // Shift: the browser's own menu, on purpose.
      if (e.shiftKey) return;
      const t = e.target as HTMLElement;
      if (t.closest("[data-own-menu]")) return;
      e.preventDefault();
      const items: Item[] = [];
      const field = t.closest("input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, [contenteditable=''], [contenteditable=true]") as HTMLInputElement | HTMLTextAreaElement | HTMLElement | null;
      const words = window.getSelection()?.toString() ?? "";
      const link = t.closest("a") as HTMLAnchorElement | null;
      const img = t.closest("img") as HTMLImageElement | null;

      if (field) {
        const editable = !(field as HTMLInputElement).readOnly && !(field as HTMLInputElement).disabled;
        field.focus();
        if (editable) items.push({ key: "cut", label: tr("قص", "Cut"), icon: Scissors, run: () => void document.execCommand("cut") });
        items.push({ key: "copy", label: tr("نسخ", "Copy"), icon: Copy, run: () => void document.execCommand("copy") });
        if (editable)
          items.push({
            key: "paste",
            label: tr("لصق", "Paste"),
            icon: ClipboardPaste,
            run: async () => {
              const text = await navigator.clipboard?.readText().catch(() => "");
              if (text) document.execCommand("insertText", false, text);
            },
          });
        items.push({
          key: "all",
          label: tr("تحديد الكل", "Select all"),
          icon: TextSelect,
          run: () => {
            field.focus();
            if ("select" in field && typeof field.select === "function") field.select();
            else document.execCommand("selectAll");
          },
        });
      } else {
        if (words.trim()) items.push({ key: "copy-words", label: tr("نسخ النص المحدد", "Copy the chosen text"), icon: Copy, run: () => void copy(words) });
        if (link && hrefOf(link)) {
          const href = new URL(hrefOf(link), location.href).href;
          const place = placeOf(href);
          const open = {
            task: tr("افتح المهمة", "Open the task"),
            track: tr("افتح المحور", "Open the track"),
            project: tr("افتح المشروع", "Open the project"),
            folder: tr("افتح المجلد", "Open the folder"),
            person: tr("افتح صفحة الشخص", "Open the person's page"),
            team: tr("افتح الفريق", "Open the team"),
            chat: tr("افتح المحادثة", "Open the chat"),
          };
          const inside = new URL(href).origin === location.origin;
          items.push(
            {
              key: "open",
              label: place ? open[place] : tr("افتح", "Open"),
              icon: ExternalLink,
              sep: items.length > 0,
              run: () => {
                if (inside) router.push(href.slice(location.origin.length));
                else window.open(href, "_blank", "noopener");
              },
            },
            { key: "tab", label: tr("افتح في تبويب جديد", "Open in a new tab"), icon: SquareArrowOutUpRight, run: () => void window.open(href, "_blank", "noopener") },
            { key: "copy-link", label: tr("انسخ الرابط", "Copy the link"), icon: Link2, run: () => void copy(href) },
          );
        }
        // The project under the mouse: what the link opens, else whose card or circle this is, else the project whose page we are on.
        const to = link && hrefOf(link);
        const project = (to && projectIn(to)) || Number(t.closest<HTMLElement>("[data-project]")?.dataset.project) || (!to && !img && /^\/projects\/(\d+)/.exec(location.pathname)?.[1]);
        if (project) {
          const id = Number(project), on = isMarked(id);
          items.push({ key: "priority", label: on ? tr("أزل أولوية المشروع", "Remove the project's priority") : tr("اجعل المشروع أولوية", "Make the project a priority"), icon: on ? StarOff : Star, sep: items.length > 0, run: () => flipMark(id) });
        }
        // What the features add for it: a project's folder (features/projects/components/folder-menu.tsx), a task's track, a track's name and lead (features/tasks/components/track-menu.tsx).
        const at = to ? new URL(to, location.href) : img ? null : new URL(location.href);
        menuItemsFor({ el: t, at: at?.origin === location.origin ? at : null, project: project ? Number(project) : null }).forEach((it, i) => items.push({ ...it, sep: i ? it.sep : items.length > 0 }));
        if (img?.src) {
          items.push(
            {
              key: "copy-img",
              label: tr("انسخ الصورة", "Copy the picture"),
              icon: ImageIcon,
              sep: items.length > 0,
              run: async () => {
                try {
                  const blob = await fetch(img.src).then((r) => r.blob());
                  const png = blob.type === "image/png" ? blob : await toPng(blob);
                  await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
                } catch {
                  void copy(img.src);
                }
              },
            },
            { key: "open-img", label: tr("افتح الصورة", "Open the picture"), icon: SquareArrowOutUpRight, run: () => void window.open(img.src, "_blank", "noopener") },
          );
        }
        items.push(
          { key: "back", label: tr("رجوع", "Back"), icon: document.dir === "rtl" ? ArrowRight : ArrowLeft, sep: items.length > 0, run: () => router.back() },
          { key: "forward", label: tr("تقدّم", "Forward"), icon: document.dir === "rtl" ? ArrowLeft : ArrowRight, run: () => router.forward() },
          { key: "reload", label: tr("أعد تحميل الصفحة", "Reload the page"), icon: RotateCw, run: () => location.reload() },
          { key: "here", label: tr("انسخ رابط هذه الصفحة", "Copy this page's link"), icon: Link2, run: () => void copy(location.href) },
        );
      }
      setPos(null);
      setMenu({ x: e.clientX, y: e.clientY, items });
    };
    document.addEventListener("contextmenu", onMenu);
    return () => document.removeEventListener("contextmenu", onMenu);
  }, [router, tr]);

  // Placed at the pointer, kept inside the window, then focused for the keyboard.
  useLayoutEffect(() => {
    if (!menu || !box.current) return;
    try {
      // The top layer: above an open window (<dialog>) too.
      box.current.showPopover();
    } catch {
      /* shown already, or no popovers in this browser */
    }
    const r = box.current.getBoundingClientRect();
    const rtl = document.dir === "rtl";
    let left = rtl ? menu.x - r.width : menu.x;
    if (left + r.width > innerWidth - 8) left = innerWidth - 8 - r.width;
    if (left < 8) left = 8;
    let top = menu.y;
    if (top + r.height > innerHeight - 8) top = Math.max(8, menu.y - r.height);
    setPos({ left, top });
    box.current.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      close();
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("blur", close);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("blur", close);
    };
  }, [menu, close]);

  if (!menu) return null;
  const move = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const all = [...(box.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : (at + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length;
    all[next]?.focus();
  };
  // Inside the open window when there is one: an open window makes everything outside it unclickable.
  const modal = [...document.querySelectorAll("dialog[open]")].filter((d) => d.matches(":modal")).pop();
  return createPortal(
    <div
      ref={box}
      popover="manual"
      role="menu"
      aria-label={tr("قائمة", "Menu")}
      tabIndex={-1}
      onKeyDown={move}
      onContextMenu={(e) => e.preventDefault()}
      className={cn("sm-menu", pos && "is-placed")}
      style={pos ? { left: pos.left, top: pos.top } : { left: menu.x, top: menu.y }}
    >
      {menu.items.map((it) => (
        <button
          key={it.key}
          type="button"
          role="menuitem"
          className={cn("sm-item", it.sep && "has-sep")}
          onClick={() => {
            close();
            void it.run();
          }}
        >
          <it.icon size={15} aria-hidden />
          {it.label}
        </button>
      ))}
    </div>,
    modal ?? document.body,
  );
}

/** Pictures go to the clipboard as PNG (the only kind every browser takes): drawn once on a canvas. */
async function toPng(blob: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement("canvas");
  c.width = bmp.width;
  c.height = bmp.height;
  c.getContext("2d")!.drawImage(bmp, 0, 0);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("png"))), "image/png"));
}
