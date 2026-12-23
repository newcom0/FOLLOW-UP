import { Hash, Lock, Trash2, Volume2 } from "lucide-react";
import { useId, useState } from "react";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Button, Dialog, Field, PeoplePicker, Select, Textarea, errorText, useToast } from "@/shared/ui";
import { chatApi } from "../../api";
import { channelName, SERVER_LIMITS as S } from "../../rules";
import type { Channel, ChannelKind, Server } from "../../types";
import { useOpenChat } from "../open-chat";

/**
 * Make a channel, like Discord's "Create Channel": its kind (text; voice is coming), its name (written the channel way
 * as it is typed: "Launch plan" → "launch-plan"), and "Private channel" with the people who may see it. With `channel`
 * it changes one instead: name, topic, private and its people, and deleting it.
 */
export function ChannelDialog({
  open,
  onClose,
  server,
  categoryId,
  pickCategory,
  channel,
  people,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  server: Server;
  /** Where a new channel goes (null: above the categories). */
  categoryId?: number | null;
  /** The category is chosen in the form, starting from `categoryId` (for a new channel). */
  pickCategory?: boolean;
  channel?: Channel;
  people: Map<number, User>;
  onSaved: () => void;
}) {
  const { tr } = useFmt();
  const toast = useToast();
  const openChat = useOpenChat();
  const id = useId();
  const [kind, setKind] = useState<ChannelKind>("text");
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [priv, setPriv] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [into, setInto] = useState<number | null>(null);

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setKind(channel?.kind ?? "text");
      setName(channel?.name ?? "");
      setTopic(channel?.topic ?? "");
      setPriv(channel?.private ?? false);
      setPicked(channel?.member_ids ?? []);
      setErrors({});
      setFormError(undefined);
      setDeleting(false);
      setInto(categoryId ?? null);
    }
  }

  const category = server.categories.find((c) => c.id === (channel ? channel.category_id : categoryId));
  // The server's people who can be picked for a private channel (its owner always sees it).
  const candidates = server.member_ids.filter((uid) => uid !== server.owner_id).flatMap((uid) => people.get(uid) ?? []);
  const clean = channelName(name);

  const save = async () => {
    if (!clean) {
      setErrors({ name: tr("اكتب اسم القناة بحروف أو أرقام.", "Write the channel's name with letters or digits.") });
      return;
    }
    setBusy(true);
    setErrors({});
    setFormError(undefined);
    try {
      if (channel) {
        await chatApi.updateChannel(channel.id, { name: clean, topic, private: priv, member_ids: priv ? picked : [] });
        toast(tr("حُفظت القناة.", "The channel is saved."));
        onSaved();
        onClose();
      } else {
        const made = await chatApi.createChannel(server.id, { name: clean, kind, category_id: (pickCategory ? into : categoryId) ?? null, private: priv, member_ids: priv ? picked : [] });
        onSaved();
        onClose();
        openChat(`/chat/${made.key}`);
      }
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else setFormError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!channel) return;
    setBusy(true);
    try {
      await chatApi.deleteChannel(channel.id);
      toast(tr(`حُذفت القناة #${channel.name}.`, `#${channel.name} is deleted.`));
      onSaved();
      onClose();
      openChat(`/chat/s-${server.id}`);
    } catch (e) {
      setFormError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  const KINDS: { key: ChannelKind; icon: React.ReactNode; title: string; body: string; soon?: boolean }[] = [
    { key: "text", icon: <Hash size={20} aria-hidden="true" />, title: tr("نصية", "Text"), body: tr("أرسل الرسائل والصور والملفات والرموز وصور GIF والآراء.", "Send messages, images, files, emoji, GIFs and opinions.") },
    { key: "voice", icon: <Volume2 size={20} aria-hidden="true" />, title: tr("صوتية", "Voice"), body: tr("تحدّثوا معاً بالصوت. قريباً.", "Talk together by voice. Coming soon."), soon: true },
  ];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={
        <span className="flex flex-col">
          {channel ? tr(`إعدادات #${channel.name}`, `#${channel.name} settings`) : tr("أنشئ قناة", "Create channel")}
          {!channel && !pickCategory && category && <span className="text-xs font-normal text-muted">{tr(`في ${category.name}`, `in ${category.name}`)}</span>}
        </span>
      }
      footer={
        deleting ? (
          <>
            <Button variant="secondary" onClick={() => setDeleting(false)}>
              {tr("تراجع", "Keep it")}
            </Button>
            <Button onClick={remove} disabled={busy} className="bg-danger text-white hover:bg-danger/90">
              {tr("نعم، احذف القناة", "Yes, delete the channel")}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              {tr("إلغاء", "Cancel")}
            </Button>
            <Button onClick={save} disabled={busy || !clean}>
              {busy ? tr("جارٍ الحفظ…", "Saving…") : channel ? tr("احفظ", "Save") : tr("أنشئ القناة", "Create channel")}
            </Button>
          </>
        )
      }
    >
      {deleting && channel ? (
        <p className="text-sm leading-relaxed">
          {tr(`ستُحذف #${channel.name} وكل رسائلها لكل الأعضاء. لا يمكن التراجع عن هذا.`, `#${channel.name} and all its messages will be deleted for every member. This can't be undone.`)}
        </p>
      ) : (
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {!channel && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-xs font-semibold text-muted uppercase">{tr("نوع القناة", "Channel type")}</legend>
              {KINDS.map((k) => (
                <label
                  key={k.key}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors",
                    k.soon ? "cursor-not-allowed border-line opacity-60" : "cursor-pointer",
                    kind === k.key ? "border-accent bg-accent-soft/40" : "border-line hover:bg-card-2",
                  )}
                >
                  <input type="radio" name={`${id}-kind`} value={k.key} checked={kind === k.key} disabled={k.soon} onChange={() => setKind(k.key)} className="size-4 accent-(--accent)" />
                  <span className="text-muted">{k.icon}</span>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-sm font-semibold">{k.title}</span>
                    <span className="text-xs text-muted">{k.body}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <Field label={tr("اسم القناة", "Channel name")} htmlFor={`${id}-name`} error={errors.name} hint={name && clean !== name.trim() ? tr(`تُكتب هكذا: #${clean}`, `It is written: #${clean}`) : undefined}>
            <div className="flex items-center gap-1.5 rounded-lg border border-line bg-card-2 px-3 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent-soft">
              <Hash size={16} aria-hidden="true" className="shrink-0 text-faint" />
              {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a dialog moves focus into itself when it opens (WAI-ARIA dialog pattern) */}
              <input id={`${id}-name`} autoFocus dir="auto" maxLength={S.channel} value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("قناة-جديدة", "new-channel")} className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-faint" />
            </div>
          </Field>
          {pickCategory && !channel && server.categories.length > 0 && (
            <Field label={tr("الفئة", "Category")} htmlFor={`${id}-category`}>
              <Select id={`${id}-category`} value={into ?? ""} onChange={(e) => setInto(e.target.value ? Number(e.target.value) : null)}>
                {server.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                <option value="">{tr("بلا فئة", "No category")}</option>
              </Select>
            </Field>
          )}
          {channel && (
            <Field label={tr("وصف القناة", "Channel topic")} htmlFor={`${id}-topic`} error={errors.topic} hint={tr("يظهر تحت اسمها، ليعرف الجميع ما مكانها.", "Shows under its name, so everyone knows what it's for.")}>
              <Textarea id={`${id}-topic`} dir="auto" rows={2} maxLength={S.topic} value={topic} onChange={(e) => setTopic(e.target.value)} />
            </Field>
          )}
          <div className="flex items-start justify-between gap-4">
            <span className="flex flex-col gap-0.5">
              <span id={`${id}-priv`} className="flex items-center gap-1.5 text-sm font-semibold">
                <Lock size={14} aria-hidden="true" />
                {tr("قناة خاصة", "Private channel")}
              </span>
              <span className="text-xs text-muted">{tr("يراها فقط من تختارهم من أعضاء الخادم.", "Only the server members you pick can see it.")}</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={priv}
              aria-labelledby={`${id}-priv`}
              onClick={() => setPriv(!priv)}
              className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", priv ? "bg-accent" : "bg-line-strong/60")}
            >
              <span className={cn("absolute start-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform", priv && "translate-x-5 rtl:-translate-x-5")} />
            </button>
          </div>
          {priv && (
            <PeoplePicker
              people={candidates}
              value={picked}
              onChange={setPicked}
              error={errors.member_ids}
              legend={{ ar: "من يرى القناة (مع صاحب الخادم)", en: "Who sees the channel (with the server's owner)" }}
            />
          )}
          {formError && (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {formError}
            </p>
          )}
          {channel && (
            <button type="button" onClick={() => setDeleting(true)} className="flex items-center gap-1.5 self-start rounded-lg px-2 py-1.5 text-sm font-medium text-danger hover:bg-danger-soft">
              <Trash2 size={15} aria-hidden="true" />
              {tr("احذف القناة", "Delete the channel")}
            </button>
          )}
          <button type="submit" hidden />
        </form>
      )}
    </Dialog>
  );
}
