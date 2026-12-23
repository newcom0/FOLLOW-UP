import { ChevronDown, FolderPlus, Hash, LogOut, Plus, Settings, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { errorText, useToast } from "@/shared/ui";
import { chatApi } from "../../api";
import { canOpenServerSettings, SERVER_LIMITS as S, serverCan } from "../../rules";
import type { Channel, Server, ServerCategory } from "../../types";
import { ChannelIcon } from "./channel-icon";
import { NameDialog } from "./name-dialog";

/** Closed categories, kept between visits (like Discord). */
const CLOSED_KEY = "p3.chat.closed-categories";
const readClosed = (): number[] => {
  try {
    return JSON.parse(localStorage.getItem(CLOSED_KEY) ?? "[]") as number[];
  } catch {
    return [];
  }
};

/**
 * A server's side: its name (a menu: invite people, the settings, a new channel or category, leave it), then its channels
 * by category. A category folds away with its arrow; the open channel stays in view even in a folded one, like Discord.
 * The owner (and the CEO) sees "+" on each category and a gear on each channel.
 */
export function ServerSidebar({
  server,
  me,
  active,
  onChanged,
  onInvite,
  onSettings,
  onNewChannel,
  onEditChannel,
}: {
  server: Server;
  me: User;
  active?: string;
  onChanged: () => void;
  onInvite: () => void;
  onSettings: () => void;
  onNewChannel: (categoryId: number | null) => void;
  onEditChannel: (c: Channel) => void;
}) {
  const { tr } = useFmt();
  const toast = useToast();
  const router = useRouter();
  // Each part by its permission (the owner and the CEO have them all), like Discord.
  const manage = serverCan(server, "manage_channels");
  const invite = serverCan(server, "invite_members");
  const settings = canOpenServerSettings(server);
  const leaves = server.owner_id !== me.id && server.member_ids.includes(me.id);
  const [menu, setMenu] = useState(false);
  const [closed, setClosed] = useState<number[]>(readClosed);
  const [naming, setNaming] = useState<{ category?: ServerCategory } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  // The menu closes on a press outside it and on Escape.
  useEffect(() => {
    if (!menu) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setMenu(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // this menu only, not the window under it
      setMenu(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [menu]);

  const toggle = (id: number) => {
    const next = closed.includes(id) ? closed.filter((x) => x !== id) : [...closed, id];
    setClosed(next);
    try {
      localStorage.setItem(CLOSED_KEY, JSON.stringify(next));
    } catch {
      // Not kept: fine.
    }
  };

  const leave = async () => {
    setMenu(false);
    try {
      await chatApi.leaveServer(server.id);
      toast(tr(`غادرت ${server.name}.`, `You left ${server.name}.`));
      onChanged();
      router.push("/chat");
    } catch (e) {
      toast(errorText(e, tr));
    }
  };

  const groups: { category: ServerCategory | null; channels: Channel[] }[] = [
    { category: null, channels: server.channels.filter((c) => c.category_id === null) },
    ...server.categories.map((category) => ({ category, channels: server.channels.filter((c) => c.category_id === category.id) })),
  ];

  const item = "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-start text-sm hover:bg-accent hover:text-on-accent focus-visible:bg-accent focus-visible:text-on-accent";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={box} className="relative border-b border-line">
        <button
          type="button"
          onClick={() => setMenu(!menu)}
          aria-expanded={menu}
          aria-haspopup="menu"
          className="flex h-12 w-full items-center gap-2 px-4 text-start font-semibold transition-colors hover:bg-chip/60"
        >
          <span dir="auto" className="min-w-0 flex-1 truncate">
            {server.name}
          </span>
          {menu ? <X size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
        </button>
        {menu && (
          <div role="menu" aria-label={tr(`قائمة ${server.name}`, `${server.name} menu`)} className="menu-pop absolute inset-x-2 top-full z-30 mt-1 flex flex-col rounded-xl border border-line bg-pop p-1.5 shadow-xl">
            {invite && (
              <button type="button" role="menuitem" onClick={() => (setMenu(false), onInvite())} className={cn(item, "text-accent-ink")}>
                <UserPlus size={16} aria-hidden="true" />
                {tr("ادعُ زملاءك", "Invite people")}
              </button>
            )}
            {settings && (
              <button type="button" role="menuitem" onClick={() => (setMenu(false), onSettings())} className={item}>
                <Settings size={16} aria-hidden="true" />
                <span className="flex-1">{tr("إعدادات الخادم", "Server settings")}</span>
                {server.requests > 0 && (
                  <span className="rounded-full bg-danger px-1.5 text-[11px] font-bold text-white" aria-label={tr(`${server.requests} طلبات انضمام`, `${server.requests} join requests`)}>
                    {server.requests}
                  </span>
                )}
              </button>
            )}
            {manage && (
              <>
                <button type="button" role="menuitem" onClick={() => (setMenu(false), onNewChannel(server.categories[0]?.id ?? null))} className={item}>
                  <Plus size={16} aria-hidden="true" />
                  {tr("أنشئ قناة", "Create channel")}
                </button>
                <button type="button" role="menuitem" onClick={() => (setMenu(false), setNaming({}))} className={item}>
                  <FolderPlus size={16} aria-hidden="true" />
                  {tr("أنشئ فئة", "Create category")}
                </button>
              </>
            )}
            {leaves && (
              <>
                {(invite || settings || manage) && <span aria-hidden="true" className="mx-2 my-1 border-t border-line" />}
                <button type="button" role="menuitem" onClick={() => void leave()} className={cn(item, "text-danger hover:bg-danger hover:text-white focus-visible:bg-danger focus-visible:text-white")}>
                  <LogOut size={16} aria-hidden="true" className="rtl:-scale-x-100" />
                  {tr("غادر الخادم", "Leave server")}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <nav aria-label={tr(`قنوات ${server.name}`, `${server.name} channels`)} className="relative min-h-0 flex-1 overflow-y-auto px-2 pt-3 pb-4">
        {groups.map(({ category, channels }) => {
          if (!category && !channels.length) return null;
          const folded = !!category && closed.includes(category.id);
          // A folded category still shows its open channel and the ones with unread messages, like Discord.
          const shown = folded ? channels.filter((c) => c.key === active || c.unread > 0) : channels;
          return (
            <section key={category?.id ?? "top"} aria-label={category?.name} className="mb-3">
              {category && (
                <div className="group/cat mb-0.5 flex items-center gap-1 ps-0.5 pe-1">
                  <button
                    type="button"
                    onClick={() => toggle(category.id)}
                    aria-expanded={!folded}
                    className="flex min-w-0 flex-1 items-center gap-0.5 py-1 text-[11px] font-bold tracking-wide text-muted uppercase hover:text-text"
                  >
                    <ChevronDown size={12} aria-hidden="true" className={cn("shrink-0 transition-transform", folded && "-rotate-90 rtl:rotate-90")} />
                    <span dir="auto" className="truncate">
                      {category.name}
                    </span>
                  </button>
                  {manage && (
                    <>
                      <button
                        type="button"
                        onClick={() => setNaming({ category })}
                        aria-label={tr(`إعدادات الفئة ${category.name}`, `${category.name} category settings`)}
                        className="rounded p-0.5 text-muted opacity-0 group-hover/cat:opacity-100 hover:text-text focus-visible:opacity-100"
                      >
                        <Settings size={13} aria-hidden="true" />
                      </button>
                      <button type="button" onClick={() => onNewChannel(category.id)} aria-label={tr(`أنشئ قناة في ${category.name}`, `Create a channel in ${category.name}`)} className="rounded p-0.5 text-muted hover:text-text">
                        <Plus size={15} aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              )}
              <ul className="flex flex-col gap-0.5">
                {shown.map((c) => {
                  const on = c.key === active;
                  return (
                    <li key={c.id} className="group/ch relative">
                      <Link
                        href={`/chat/${c.key}`}
                        aria-current={on ? "page" : undefined}
                        className={cn(
                          "flex h-8 items-center gap-1.5 rounded-md ps-2 pe-8 text-[15px] transition-colors",
                          on ? "bg-chip font-medium text-text" : c.unread ? "font-semibold text-text hover:bg-chip/60" : "text-muted hover:bg-chip/60 hover:text-text",
                        )}
                      >
                        <ChannelIcon channel={c} className="shrink-0 text-faint" />
                        <span dir="auto" className="truncate">
                          {c.name}
                        </span>
                        {c.unread > 0 && !on && (
                          <span className="sr-only">
                            {tr(`، ${c.unread} غير مقروءة`, `, ${c.unread} unread`)}
                          </span>
                        )}
                      </Link>
                      {c.unread > 0 && !on && <span aria-hidden="true" className="absolute top-1/2 -start-2 h-2 w-1 -translate-y-1/2 rounded-e-full bg-text" />}
                      {manage && (
                        <button
                          type="button"
                          onClick={() => onEditChannel(c)}
                          aria-label={tr(`إعدادات #${c.name}`, `#${c.name} settings`)}
                          className={cn("absolute end-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-text focus-visible:opacity-100", on ? "opacity-100" : "opacity-0 group-hover/ch:opacity-100")}
                        >
                          <Settings size={14} aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
        {!server.channels.length && (
          <p className="flex items-center gap-2 px-2 py-4 text-sm text-muted">
            <Hash size={16} aria-hidden="true" />
            {manage ? tr("لا قنوات بعد. أنشئ أول قناة.", "No channels yet. Create the first one.") : tr("لا قنوات تراها هنا بعد.", "No channels you can see yet.")}
          </p>
        )}
      </nav>

      <NameDialog
        open={!!naming}
        onClose={() => setNaming(null)}
        title={naming?.category ? tr(`إعدادات الفئة`, "Category settings") : tr("أنشئ فئة", "Create category")}
        label={tr("اسم الفئة", "Category name")}
        initial={naming?.category?.name ?? ""}
        saveLabel={naming?.category ? tr("احفظ", "Save") : tr("أنشئ الفئة", "Create category")}
        max={S.category}
        onSave={async (name) => {
          if (naming?.category) await chatApi.renameCategory(naming.category.id, name);
          else await chatApi.createCategory(server.id, name);
          onChanged();
        }}
        onDelete={
          naming?.category
            ? async () => {
                await chatApi.deleteCategory(naming.category!.id);
                toast(tr("حُذفت الفئة، وبقيت قنواتها.", "The category is deleted; its channels stay."));
                onChanged();
              }
            : undefined
        }
      />
    </div>
  );
}
