import { Megaphone, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, Field, Input, PeoplePicker, Textarea, errorText, useToast } from "@/shared/ui";
import { chatApi } from "../../api";
import { BROADCAST_LIMITS as B, parseKey } from "../../rules";
import type { Conversation } from "../../types";
import { useOpenChat } from "../open-chat";

/**
 * A new broadcast channel (like Telegram's): its name and, if wanted, what it is about. Its maker owns it; it opens
 * after, empty, ready for the first post. Anyone in the company finds it in "Broadcast channels" and joins to read.
 */
export function CreateBroadcastDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated?: (c: Conversation) => void }) {
  const { tr } = useFmt();
  const openChat = useOpenChat();
  const id = useId();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);

  // Each time it opens it starts empty.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName("");
      setDescription("");
      setErrors({});
      setFormError(undefined);
    }
  }

  const create = async () => {
    if (!name.trim()) return setErrors({ name: tr("اكتب اسم القناة.", "Enter the channel's name.") });
    setBusy(true);
    setErrors({});
    setFormError(undefined);
    try {
      const c = await chatApi.createBroadcast({ name, description });
      onCreated?.(c);
      onClose();
      openChat(`/chat/${c.key}`);
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else setFormError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={tr("قناة بث جديدة", "New broadcast channel")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={create} disabled={busy}>
            {busy ? tr("جارٍ الإنشاء…", "Creating…") : tr("أنشئ القناة", "Create the channel")}
          </Button>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <div className="flex items-start gap-3 rounded-xl border border-line bg-card-2 p-3">
          <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
            <Megaphone size={17} />
          </span>
          <p className="text-sm leading-relaxed text-muted">
            {tr(
              "تنشر فيها أنت ومن تختارهم مشرفين. يجدها زملاؤك وينضمون إليها ليقرؤوا ويتفاعلوا مع المنشورات، دون أن يكتبوا فيها.",
              "You, and the admins you pick, post in it. Colleagues find it and join to read and react to the posts, without writing in it.",
            )}
          </p>
        </div>
        <Field
          label={
            <>
              {tr("اسم القناة", "Channel name")} <span aria-hidden="true" className="text-danger">*</span>
            </>
          }
          htmlFor={`${id}-name`}
          error={errors.name}
        >
          {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a dialog moves focus into itself when it opens (WAI-ARIA dialog pattern) */}
          <Input id={`${id}-name`} autoFocus dir="auto" maxLength={B.name} value={name} invalid={!!errors.name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={tr("الوصف (اختياري)", "Description (optional)")} htmlFor={`${id}-about`} error={errors.description}>
          <Textarea id={`${id}-about`} dir="auto" rows={3} maxLength={B.description} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        {formError && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {formError}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

/**
 * A broadcast channel's settings, for its owner (and the CEO): its name, its description, its members (people can be
 * added or taken out, 15 December 2026), the members who post with the owner (admins), and deleting it with everything
 * posted in it (after a second question).
 */
export function BroadcastSettings({ open, onClose, channel, people, onChanged }: { open: boolean; onClose: () => void; channel: Conversation; people: Map<number, User>; onChanged: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const openChat = useOpenChat();
  const id = useId();
  const channelId = parseKey(channel.key)?.id ?? 0;
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [admins, setAdmins] = useState<number[]>([]);
  const [memberIds, setMemberIds] = useState<number[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Each time it opens it shows the channel as it is now.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName(channel.title);
      setDescription(channel.description ?? "");
      setAdmins(channel.admin_ids ?? []);
      setMemberIds(channel.member_ids.filter((x) => x !== channel.created_by));
      setErrors({});
      setFormError(undefined);
      setDeleting(false);
    }
  }
  // Who can be added: active staff, not the system admin (no chat), not the owner (always in it).
  const candidates = [...people.values()].filter((u) => u.active && u.role !== "admin" && u.id !== channel.created_by);
  // The admins are picked from its members as chosen above (the owner always posts, so they aren't in the list).
  const members = memberIds.flatMap((x) => people.get(x) ?? []);
  const setMembers = (ids: number[]) => {
    setMemberIds(ids);
    setAdmins((list) => list.filter((x) => ids.includes(x))); // someone taken out stops being an admin
  };

  const save = async () => {
    if (!name.trim()) return setErrors({ name: tr("اكتب اسم القناة.", "Enter the channel's name.") });
    setBusy(true);
    setErrors({});
    setFormError(undefined);
    try {
      await chatApi.updateBroadcast(channelId, { name, description, member_ids: memberIds, admin_ids: admins });
      toast(tr("حُفظت القناة.", "The channel is saved."));
      onChanged();
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else setFormError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setFormError(undefined);
    try {
      await chatApi.deleteBroadcast(channelId);
      toast(tr(`حُذفت قناة ${channel.title}.`, `${channel.title} was deleted.`));
      onClose();
      onChanged();
      openChat("/chat");
    } catch (e) {
      setFormError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => (deleting ? setDeleting(false) : onClose())}
      title={deleting ? tr(`حذف ${channel.title}؟`, `Delete ${channel.title}?`) : tr("إعدادات القناة", "Channel settings")}
      footer={
        deleting ? (
          <>
            <Button variant="secondary" onClick={() => setDeleting(false)}>
              {tr("رجوع", "Back")}
            </Button>
            <Button onClick={remove} disabled={busy} className="bg-danger text-white hover:bg-danger/90">
              {tr("احذف القناة", "Delete the channel")}
            </Button>
          </>
        ) : (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" onClick={() => setDeleting(true)} className="text-danger hover:bg-danger-soft hover:text-danger">
              <Trash2 size={16} aria-hidden="true" />
              {tr("احذف القناة", "Delete the channel")}
            </Button>
            <span className="flex gap-2">
              <Button variant="secondary" onClick={onClose}>
                {tr("إلغاء", "Cancel")}
              </Button>
              <Button onClick={save} disabled={busy}>
                {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("احفظ", "Save")}
              </Button>
            </span>
          </div>
        )
      }
    >
      {deleting ? (
        <p className="text-sm leading-relaxed text-muted">
          {tr(
            "تُحذف القناة وكل ما نُشر فيها من رسائل وملفات عند جميع أعضائها، ولا يمكن التراجع عن ذلك.",
            "The channel and everything posted in it, messages and files, are deleted for all its members. This can't be undone.",
          )}
        </p>
      ) : (
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Field label={tr("اسم القناة", "Channel name")} htmlFor={`${id}-name`} error={errors.name}>
            <Input id={`${id}-name`} dir="auto" maxLength={B.name} value={name} invalid={!!errors.name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={tr("الوصف", "Description")} htmlFor={`${id}-about`} error={errors.description}>
            <Textarea id={`${id}-about`} dir="auto" rows={3} maxLength={B.description} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <PeoplePicker
            people={candidates}
            value={memberIds}
            onChange={setMembers}
            error={errors.member_ids}
            legend={{ ar: "الأعضاء: يقرؤون القناة ويتفاعلون", en: "Members: they read and react" }}
          />
          {members.length > 0 ? (
            <PeoplePicker people={members} value={admins} onChange={setAdmins} error={errors.admin_ids} legend={{ ar: "المشرفون: ينشرون معك", en: "Admins: they post with you" }} />
          ) : (
            <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">
              {tr("تختار المشرفين من أعضاء القناة. أضف أعضاء أولاً.", "Admins are picked from the channel's members. Add members first.")}
            </p>
          )}
          {formError && (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {formError}
            </p>
          )}
          <button type="submit" hidden />
        </form>
      )}
    </Dialog>
  );
}
