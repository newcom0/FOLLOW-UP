import { Ban, Check, DoorOpen, Inbox, Pipette, ScrollText, Shield, Smile, Trash2, UserRound, Users, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { useFmt, type Tr } from "@/shared/lib/i18n";
import { firstPicture, usePasteFiles } from "@/shared/lib/paste-files";
import { cn } from "@/shared/lib/utils";
import { Button, ColorPicker, Field, Input, errorText, useToast } from "@/shared/ui";
import { chatApi } from "../../api";
import { canManageServer, SERVER_LIMITS as S, serverCan } from "../../rules";
import { BANNERS, bannerBg, bannerInk, isCustomBanner, squareIcon } from "../../servers";
import type { Server, ServerBanner } from "../../types";
import { ServerIcon } from "./server-icon";
import { AccessSection } from "./settings/access-section";
import { AuditSection } from "./settings/audit-section";
import { BansSection } from "./settings/bans-section";
import { EmojiSection } from "./settings/emoji-section";
import { HexField } from "./settings/hex-field";
import { MembersSection } from "./settings/members-section";
import { RequestsSection } from "./settings/requests-section";
import { RolesSection } from "./settings/roles-section";
import { useOpenChat } from "../open-chat";

export type ServerSection = "profile" | "roles" | "emoji" | "members" | "access" | "requests" | "bans" | "audit" | "delete";

/** One part of a server's settings, as it is offered: its name, its sign, and how many wait in it. */
export interface ServerSetting {
  key: ServerSection;
  label: string;
  icon: React.ReactNode;
  badge?: number;
  danger?: boolean;
}

/** The parts of the server's settings this person may open (the owner and the CEO: all of them). */
export function serverSettings(server: Server, me: User, tr: Tr): ServerSetting[] {
  const can = (p: Parameters<typeof serverCan>[1]) => serverCan(server, p);
  const ALL: (ServerSetting & { show: boolean })[] = [
    { key: "profile", label: tr("ملف الخادم", "Server profile"), icon: <UserRound size={17} aria-hidden="true" />, show: can("manage_server") },
    { key: "roles", label: tr("الأدوار", "Roles"), icon: <Shield size={17} aria-hidden="true" />, show: can("manage_roles") },
    { key: "emoji", label: tr("الرموز التعبيرية", "Emoji"), icon: <Smile size={17} aria-hidden="true" />, show: can("manage_emoji") },
    { key: "members", label: tr("الأعضاء", "Members"), icon: <Users size={17} aria-hidden="true" />, show: can("manage_roles") || can("kick_members") || can("ban_members") },
    { key: "access", label: tr("الدخول", "Access"), icon: <DoorOpen size={17} aria-hidden="true" />, show: can("manage_server") },
    { key: "requests", label: tr("طلبات الانضمام", "Join requests"), icon: <Inbox size={17} aria-hidden="true" />, show: can("invite_members") && (server.access === "apply" || server.requests > 0), badge: server.requests },
    { key: "bans", label: tr("المحظورون", "Bans"), icon: <Ban size={17} aria-hidden="true" />, show: can("ban_members") },
    { key: "audit", label: tr("سجل التدقيق", "Audit log"), icon: <ScrollText size={17} aria-hidden="true" />, show: can("manage_server") },
    { key: "delete", label: tr("احذف الخادم", "Delete server"), icon: <Trash2 size={17} aria-hidden="true" />, show: canManageServer(me, server), danger: true },
  ];
  return ALL.filter((s) => s.show);
}

/** One part of a server's settings, on its own (the map opens each beside its node). `onDone`: the server is deleted. */
export function ServerSettingsPart({ section, server, me, people, onChanged, onDone }: { section: ServerSection; server: Server; me: User; people: Map<number, User>; onChanged: () => void; onDone: () => void }) {
  if (section === "profile") return <ProfileSection server={server} onChanged={onChanged} />;
  if (section === "roles") return <RolesSection server={server} me={me} onChanged={onChanged} />;
  if (section === "emoji") return <EmojiSection server={server} people={people} onChanged={onChanged} />;
  if (section === "members") return <MembersSection server={server} me={me} people={people} onChanged={onChanged} />;
  if (section === "access") return <AccessSection server={server} onChanged={onChanged} />;
  if (section === "requests") return <RequestsSection server={server} people={people} onChanged={onChanged} />;
  if (section === "bans") return <BansSection server={server} people={people} onChanged={onChanged} />;
  if (section === "audit") return <AuditSection server={server} people={people} />;
  return <DeleteSection server={server} onDone={onDone} onChanged={onChanged} />;
}

/**
 * A server's settings, over the whole screen like Discord's: the parts on the side, the open part beside them, and a
 * round "×" (or Escape) to go back. Each part shows to the people whose permissions allow it (the owner and the CEO see
 * them all; deleting the server is only theirs).
 */
export function ServerSettings({
  server,
  me,
  people,
  open,
  onClose,
  onChanged,
}: {
  server: Server;
  me: User;
  people: Map<number, User>;
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { tr } = useFmt();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const SECTIONS = serverSettings(server, me, tr);
  const [picked, setSection] = useState<ServerSection>();
  // The part picked, or the first this person may open.
  const section = picked && SECTIONS.some((s) => s.key === picked) ? picked : SECTIONS[0]?.key;

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return; // a window on top of it, or a file chooser closed without choosing
        e.preventDefault();
        onClose();
      }}
      className="drawer-in m-0 h-dvh max-h-none w-full max-w-none bg-card-2 p-0 text-text backdrop:bg-black/40"
    >
      {open && (
        <div className="flex h-full flex-col md:flex-row">
          <nav aria-labelledby={titleId} className="flex shrink-0 gap-1 overflow-x-auto border-line bg-card-2 p-3 max-md:border-b md:w-[min(40%,20rem)] md:flex-col md:items-end md:overflow-y-auto md:py-14 md:pe-3">
            <div className="flex w-full flex-col gap-0.5 md:max-w-56">
              <h2 id={titleId} dir="auto" className="mb-1 truncate px-2.5 text-xs font-bold text-muted uppercase max-md:sr-only">
                {server.name}
              </h2>
              <ul className="flex gap-1 md:flex-col md:gap-0.5">
                {SECTIONS.map((s, i) => (
                  <li key={s.key} className={cn(s.danger && i > 0 && "md:mt-2 md:border-t md:border-line md:pt-2")}>
                    <button
                      type="button"
                      onClick={() => setSection(s.key)}
                      aria-current={section === s.key ? "page" : undefined}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-start text-[15px] whitespace-nowrap transition-colors",
                        section === s.key ? "bg-chip font-medium text-text" : "text-muted hover:bg-chip/60 hover:text-text",
                        s.danger && "text-danger hover:text-danger",
                      )}
                    >
                      {s.icon}
                      <span className="flex-1">{s.label}</span>
                      {!!s.badge && <span className="rounded-full bg-danger px-1.5 text-[11px] font-bold text-white">{s.badge}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
          <div className="relative min-h-0 flex-1 overflow-y-auto bg-card">
            <div className="mx-auto max-w-3xl px-5 py-8 md:px-10 md:py-14">
              {section && <ServerSettingsPart section={section} server={server} me={me} people={people} onChanged={onChanged} onDone={onClose} />}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={tr("أغلق الإعدادات", "Close the settings")}
              className="absolute end-4 top-4 flex flex-col items-center gap-1 text-[11px] font-semibold text-muted hover:text-text md:end-8 md:top-12"
            >
              <span className="flex size-9 items-center justify-center rounded-full border-2 border-current">
                <X size={18} aria-hidden="true" />
              </span>
              <span aria-hidden="true">ESC</span>
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}

/** The server's name, picture and banner colour, with a card showing how it looks; "Save" appears when something changed. */
function ProfileSection({ server, onChanged }: { server: Server; onChanged: () => void }) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(server.name);
  const [banner, setBanner] = useState<ServerBanner>(server.banner);
  // The last colour picked on the square, kept while a ready one is tried, so coming back to "Custom" finds it.
  const [custom, setCustom] = useState<string>(isCustomBanner(server.banner) ? server.banner : "#5865f2");
  const pickCustom = (hex: string) => {
    setCustom(hex);
    setBanner(hex as ServerBanner);
  };
  const customOn = isCustomBanner(banner);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const dirty = name.trim() !== server.name || banner !== server.banner;

  const save = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await chatApi.updateServer(server.id, { name, banner });
      toast(tr("حُفظ ملف الخادم.", "The server profile is saved."));
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError && e.errors?.name ? e.errors.name : errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  const setIcon = async (picked: File | null) => {
    setBusy(true);
    try {
      await chatApi.setServerIcon(server.id, picked ? await squareIcon(picked) : null);
      toast(picked ? tr("تغيّرت صورة الخادم.", "The server icon changed.") : tr("أُزيلت صورة الخادم.", "The server icon is removed."));
      onChanged();
    } catch (e) {
      toast(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  const part = useRef<HTMLElement>(null);
  usePasteFiles(
    part,
    (pasted) => {
      const picture = firstPicture(pasted);
      if (!picture.type.startsWith("image/")) return false;
      void setIcon(picture);
    },
    !busy,
  );

  const since = new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { month: "short", year: "numeric" }).format(new Date(server.created_at));

  return (
    <section ref={part} aria-labelledby={`${id}-h`} className="flex flex-col gap-8">
      <div>
        <h3 id={`${id}-h`} className="text-xl font-semibold">
          {tr("ملف الخادم", "Server profile")}
        </h3>
        <p className="mt-1 text-sm text-muted">{tr("كيف يظهر خادمك لأعضائه.", "How your server looks to its members.")}</p>
      </div>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="flex flex-col gap-8">
          <Field label={tr("الاسم", "Name")} htmlFor={`${id}-name`} error={error}>
            <Input id={`${id}-name`} dir="auto" maxLength={S.name} value={name} invalid={!!error} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="border-t border-line pt-6">
            <p className="font-semibold">{tr("الصورة", "Icon")}</p>
            <p className="mt-1 text-sm text-muted">{tr("ننصح بصورة لا تقل عن 512×512، وتُقصّ من وسطها مربعاً.", "We recommend an image of at least 512×512; its middle is cut square.")}</p>
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => void setIcon(e.target.files?.[0] ?? null)} />
            <div className="mt-3 flex flex-wrap gap-2">
              <Button onClick={() => file.current?.click()} disabled={busy}>
                {tr("غيّر صورة الخادم", "Change server icon")}
              </Button>
              {server.icon_url && (
                <Button variant="ghost" onClick={() => void setIcon(null)} disabled={busy}>
                  {tr("أزل الصورة", "Remove icon")}
                </Button>
              )}
            </div>
          </div>
          <fieldset className="border-t border-line pt-6">
            <legend className="sr-only">{tr("لون الغلاف", "Banner")}</legend>
            <p aria-hidden="true" className="mb-3 font-semibold">
              {tr("الغلاف", "Banner")}
            </p>
            <p className="-mt-2 mb-3 text-sm text-muted">{tr("لون خادمك في غلافه، وخلف حروف اسمه حين لا تكون له صورة.", "Your server's colour, in its banner and behind its initials when it has no icon.")}</p>
            <div role="radiogroup" aria-label={tr("لون الغلاف", "Banner colour")} className="grid grid-cols-5 gap-2.5">
              {BANNERS.map((b) => (
                <button
                  key={b.key}
                  type="button"
                  role="radio"
                  aria-checked={banner === b.key}
                  aria-label={tr(b.ar, b.en)}
                  onClick={() => setBanner(b.key)}
                  style={{ background: b.bg }}
                  className={cn("relative h-12 rounded-lg ring-offset-2 ring-offset-card transition-shadow", banner === b.key ? "ring-2 ring-accent" : "hover:ring-2 hover:ring-line-strong")}
                >
                  {banner === b.key && (
                    <span className="absolute end-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-white text-black">
                      <Check size={13} aria-hidden="true" />
                    </span>
                  )}
                </button>
              ))}
              {/* Any colour, like Discord's last tile: it shows the colour picked last, with a dropper on it. */}
              <button
                type="button"
                role="radio"
                aria-checked={customOn}
                aria-label={tr("لون من اختيارك", "A colour of your choice")}
                onClick={() => setBanner(custom as ServerBanner)}
                style={{ background: custom, color: bannerInk(custom as ServerBanner) }}
                className={cn("relative flex h-12 items-center justify-center rounded-lg border border-line ring-offset-2 ring-offset-card transition-shadow", customOn ? "ring-2 ring-accent" : "hover:ring-2 hover:ring-line-strong")}
              >
                <Pipette size={17} aria-hidden="true" />
                {customOn && (
                  <span className="absolute end-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-white text-black shadow-sm">
                    <Check size={13} aria-hidden="true" />
                  </span>
                )}
              </button>
            </div>
            {customOn && (
              <div className="mt-5 flex flex-wrap items-center gap-6 rounded-xl border border-line bg-card-2 p-4">
                <ColorPicker value={custom} onChange={pickCustom} label={tr("مربع الألوان", "Colour square")} />
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-medium">{tr("أي لون تريده", "Any colour you like")}</p>
                  <p className="max-w-56 text-xs text-muted">{tr("اختره من المربع والشريط، أو اكتب رمزه مثل #FFFFFF.", "Pick it on the square and the bar, or type its code such as #FFFFFF.")}</p>
                  <HexField value={custom} onChange={pickCustom} />
                </div>
              </div>
            )}
          </fieldset>
        </div>
        {/* The preview card: the banner, the picture, the name and its people, like Discord's. */}
        <div aria-hidden="true" className="h-fit overflow-hidden rounded-2xl border border-line bg-card-2 shadow-card lg:sticky lg:top-0">
          <div className="h-24" style={{ background: bannerBg(banner) }} />
          <div className="-mt-9 px-4 pb-4">
            <div className="w-fit rounded-[1.1rem] border-4 border-card-2">
              <ServerIcon server={{ ...server, name: name || server.name, banner }} className="size-16 rounded-xl text-base" />
            </div>
            <p dir="auto" className="mt-2 truncate font-semibold">
              {name || server.name}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
              <span className="size-2 rounded-full bg-faint" />
              {tr(`${server.member_ids.length} عضو`, `${server.member_ids.length} members`)}
            </p>
            <p className="mt-0.5 text-xs text-muted">{tr(`منذ ${since}`, `Est. ${since}`)}</p>
          </div>
        </div>
      </div>
      {dirty && (
        <div role="region" aria-label={tr("تغييرات غير محفوظة", "Unsaved changes")} className="menu-pop sticky bottom-4 flex items-center justify-between gap-3 rounded-xl bg-text px-4 py-3 text-card shadow-xl">
          <p className="text-sm font-medium">{tr("انتبه، لديك تغييرات لم تُحفظ!", "Careful, you have unsaved changes!")}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setName(server.name);
                setBanner(server.banner);
              }}
              className="rounded-lg px-3 py-1.5 text-sm hover:underline"
            >
              {tr("تراجع", "Reset")}
            </button>
            <Button onClick={save} disabled={busy} className="bg-success text-white hover:bg-success/90">
              {tr("احفظ التغييرات", "Save changes")}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Deleting the server: its name must be typed first, like Discord asks. Every channel and message goes with it. */
function DeleteSection({ server, onDone, onChanged }: { server: Server; onDone: () => void; onChanged: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const openChat = useOpenChat();
  const id = useId();
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    try {
      await chatApi.deleteServer(server.id);
      toast(tr(`حُذف ${server.name}.`, `${server.name} is deleted.`));
      onDone();
      onChanged();
      openChat("/chat");
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby={`${id}-h`} className="flex max-w-lg flex-col gap-5">
      <h3 id={`${id}-h`} className="text-xl font-semibold">
        {tr(`احذف «${server.name}»`, `Delete '${server.name}'`)}
      </h3>
      <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm leading-relaxed text-danger">
        {tr("هل أنت متأكد؟ ستُحذف كل قنوات الخادم ورسائلها لكل أعضائه، ولا يمكن التراجع عن هذا.", "Are you sure? All the server's channels and messages are deleted for every member, and this can't be undone.")}
      </p>
      <Field label={tr("اكتب اسم الخادم", "Enter the server name")} htmlFor={`${id}-name`} error={error}>
        <Input id={`${id}-name`} dir="auto" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={server.name} />
      </Field>
      <Button onClick={remove} disabled={busy || typed.trim() !== server.name} className="self-start bg-danger text-white hover:bg-danger/90">
        {tr("احذف الخادم", "Delete server")}
      </Button>
    </section>
  );
}
