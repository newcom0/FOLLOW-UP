import { Camera, Plus } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { firstPicture, usePasteFiles } from "@/shared/lib/paste-files";
import { Button, Dialog, Field, Input, errorText } from "@/shared/ui";
import { chatApi } from "../../api";
import { SERVER_LIMITS as S } from "../../rules";
import { squareIcon } from "../../servers";
import type { Server } from "../../types";
import { useOpenChat } from "../open-chat";

/**
 * "Customize your server", like Discord's: a round place for its picture (optional) and its name, which starts as
 * "<first name>'s server". Making it opens its #general channel.
 */
export function CreateServerDialog({ open, onClose, me, onCreated }: { open: boolean; onClose: () => void; me: User; onCreated: (s: Server) => void }) {
  const { tr, lang } = useFmt();
  const openChat = useOpenChat();
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const first = (lang === "en" && me.name_en ? me.name_en : me.name).split(/\s+/)[0];
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string>();
  const [error, setError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);

  // Each time it opens it starts again, with the suggested name.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName(tr(`خادم ${first}`, `${first}'s server`));
      setIcon(null);
      setPreview(undefined);
      setError(undefined);
      setFormError(undefined);
    }
  }
  // The preview's address is let go when it changes or the window closes.
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setFormError(tr("اختر صورة (PNG أو JPEG أو WebP).", "Pick a picture (PNG, JPEG or WebP)."));
      return;
    }
    try {
      const square = await squareIcon(file);
      setIcon(square);
      setPreview(URL.createObjectURL(square));
      setFormError(undefined);
    } catch {
      setFormError(tr("تعذّر فتح هذه الصورة. جرّب صورة أخرى.", "This picture couldn't be opened. Try another one."));
    }
  };

  const form = useRef<HTMLFormElement>(null);
  usePasteFiles(form, (pasted) => void pick(firstPicture(pasted)), open);

  const create = async () => {
    if (!name.trim()) {
      setError(tr("اكتب اسم الخادم.", "Write the server's name."));
      return;
    }
    setBusy(true);
    setError(undefined);
    setFormError(undefined);
    try {
      let server = await chatApi.createServer({ name });
      if (icon) server = await chatApi.setServerIcon(server.id, icon);
      onCreated(server);
      onClose();
      const general = server.channels[0];
      openChat(`/chat/${general ? general.key : `s-${server.id}`}`);
    } catch (e) {
      if (e instanceof ApiError && e.errors?.name) setError(e.errors.name);
      else setFormError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={tr("خصّص خادمك", "Customize your server")}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <Button variant="ghost" onClick={onClose}>
            {tr("رجوع", "Back")}
          </Button>
          <Button onClick={create} disabled={busy}>
            {busy ? tr("جارٍ الإنشاء…", "Creating…") : tr("أنشئ", "Create")}
          </Button>
        </div>
      }
    >
      <form
        ref={form}
        noValidate
        className="flex flex-col items-center gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <p className="text-center text-sm text-muted">{tr("أعطِ خادمك الجديد شخصية باسم وصورة. يمكنك تغييرهما دائماً لاحقاً.", "Give your new server a personality with a name and an icon. You can always change it later.")}</p>
        <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          aria-label={preview ? tr("غيّر صورة الخادم", "Change the server's picture") : tr("ارفع صورة للخادم", "Upload a picture for the server")}
          className="relative flex size-20 items-center justify-center rounded-full border-2 border-dashed border-line-strong text-muted transition-colors hover:border-accent hover:text-accent"
        >
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- a picture from this computer, before it is sent
            <img src={preview} alt="" className="size-full rounded-full object-cover" />
          ) : (
            <span className="flex flex-col items-center gap-0.5 text-[11px] font-semibold uppercase">
              <Camera size={22} aria-hidden="true" />
              {tr("ارفع", "Upload")}
            </span>
          )}
          <span aria-hidden="true" className="absolute -top-0.5 -end-0.5 flex size-6 items-center justify-center rounded-full bg-accent text-on-accent shadow">
            <Plus size={15} />
          </span>
        </button>
        <div className="w-full">
          <Field
            label={
              <>
                {tr("اسم الخادم", "Server name")} <span aria-hidden="true" className="text-danger">*</span>
              </>
            }
            htmlFor={`${id}-name`}
            error={error}
          >
            {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a dialog moves focus into itself when it opens (WAI-ARIA dialog pattern) */}
            <Input id={`${id}-name`} autoFocus dir="auto" maxLength={S.name} value={name} invalid={!!error} onChange={(e) => setName(e.target.value)} />
          </Field>
          <p className="mt-2 text-xs text-faint">{tr("يظهر الخادم لك وحدك حتى تضيف إليه زملاءك.", "Only you see the server until you add colleagues to it.")}</p>
        </div>
        {formError && (
          <p role="alert" className="w-full rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {formError}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
