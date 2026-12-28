import { ImagePlus, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { firstPicture, usePasteFiles } from "@/shared/lib/paste-files";
import { openProfile } from "@/shared/lib/people";
import { updateSessionUser, useUser } from "@/shared/lib/session";
import { isSpecial } from "@/shared/lib/special";
import { cn } from "@/shared/lib/utils";
import { Avatar, Button, CopyPictureButton, Dialog, errorText, MeHead, ProfileBanner, tabPanel, useToast, WindowFoot, WindowLead, WindowTabs } from "@/shared/ui";
import { ChangePassword } from "./change-password";
import { profileApi } from "../api";
import { makeSquare, readPicture } from "../picture";
import { centredCrop, PICTURE, PICTURE_ACCEPT, pickProblem, type Crop } from "../rules";
import type { PickedPicture, ProfileStart } from "../types";
import { MyDetails } from "./my-details";
import { CROP_VIEW, PictureCropper } from "./picture-cropper";
import { SpecialSection } from "./special-section";

type Part = "details" | "look" | "password";

/**
 * "My profile" (Yasser, 28 December 2026: not one long list any more). At the top, always in sight, me as my colleagues
 * see me: my banner, my picture (its camera changes or removes it), my name, my job and my email. Under it one part at a
 * time: my details, the badge and the banner, the password. A picture is picked (or dropped on the window, or pasted),
 * cropped to a square, and the browser sends a small 256×256 copy. Opened from the account menu (the item, or the camera
 * on the picture: `start="pick"`).
 */
export function ProfileDialog({ start = "view", onClose }: { start?: ProfileStart; onClose: () => void }) {
  const user = useUser();
  const { tr } = useFmt();
  const toast = useToast();
  const fileId = useId();
  const tabsId = useId();
  const [part, setPart] = useState<Part>("details");
  /** Something in my details is not saved yet. */
  const [unsaved, setUnsaved] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(start === "pick");
  const [picked, setPicked] = useState<PickedPicture | null>(null);
  const [crop, setCrop] = useState<Crop | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [dropping, setDropping] = useState(false);

  // The picked file's short-lived address is freed when another is picked or the window closes.
  useEffect(() => () => void (picked && URL.revokeObjectURL(picked.url)), [picked]);

  const take = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const problem = pickProblem(file);
    if (problem === "type") return setError(tr("اختر صورة بصيغة JPEG أو PNG أو WebP.", "Choose a JPEG, PNG or WebP picture."));
    if (problem === "empty") return setError(tr("الملف فارغ. اختر صورة أخرى.", "The file is empty. Choose another picture."));
    if (problem === "size") return setError(tr("الصورة أكبر من 5 ميغابايت. اختر صورة أصغر.", "The picture is bigger than 5 MB. Choose a smaller one."));
    const read = await readPicture(file);
    if (!read) return setError(tr("تعذّرت قراءة هذه الصورة، فقد تكون تالفة. جرّب صورة أخرى.", "This picture can't be read; it may be damaged. Try another one."));
    setPicked(read);
    setCrop(centredCrop(read, CROP_VIEW));
    setEditing(true);
  };

  const area = useRef<HTMLDivElement>(null);
  usePasteFiles(area, (pasted) => void take(firstPicture(pasted)), !busy);

  const save = async () => {
    if (!picked || !crop) return;
    setBusy(true);
    setError(null);
    try {
      const me = await profileApi.setMyPicture(await makeSquare(picked, crop, CROP_VIEW));
      updateSessionUser(me);
      toast(tr("حُفظت صورتك.", "Your picture is saved."));
      onClose();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      updateSessionUser(await profileApi.removeMyPicture());
      setConfirmRemove(false);
      toast(tr("أُزيلت صورتك.", "Your picture is removed."));
      back();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  /** Back from choosing to the profile (or closed, when the window opened straight on choosing). */
  const back = () => {
    setError(null);
    setPicked(null);
    setCrop(null);
    setConfirmRemove(false);
    if (start === "pick") onClose();
    else setEditing(false);
  };

  const footer = editing && (
    <>
      <Button variant="secondary" onClick={back} disabled={busy}>
        {tr("إلغاء", "Cancel")}
      </Button>
      <Button onClick={save} disabled={busy || !picked}>
        {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("احفظ الصورة", "Save picture")}
      </Button>
    </>
  );
  // Beside each part's own button, at the foot. Not while something is unsaved: it shows what is saved, and closes this.
  const seeIt = !unsaved && (
    <Button
      variant="secondary"
      onClick={() => {
        onClose();
        openProfile(user.id);
      }}
    >
      {tr("اعرض ملفي", "See my profile")}
    </Button>
  );

  return (
    <Dialog open onClose={onClose} title={editing ? tr("صورتي الشخصية", "My picture") : tr("ملفي الشخصي", "My profile")} footer={footer} unsaved={unsaved} className={editing ? undefined : "max-w-2xl"}>
      {/* A picture can be dropped anywhere on the window, or pasted with Ctrl+V. */}
      <div
        ref={area}
        className="relative"
        onDragOver={(e) => {
          if (![...e.dataTransfer.types].includes("Files")) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setDropping(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDropping(false);
          void take(e.dataTransfer.files[0]);
        }}
      >
        <input
          ref={input}
          id={fileId}
          type="file"
          accept={PICTURE_ACCEPT}
          className="peer sr-only"
          onChange={(e) => {
            void take(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        {!editing && (
          <>
            <WindowLead>
              <div className="me-top">
                {isSpecial(user) && <ProfileBanner person={user} className="me-banner" copyable />}
                <MeHead user={user} onPicture={() => setEditing(true)} />
              </div>
            </WindowLead>
            <WindowTabs
              id={tabsId}
              label={tr("أجزاء ملفي", "The parts of my profile")}
              value={part}
              onChange={setPart}
              tabs={[
                { key: "details", label: tr("بياناتي", "My details") },
                { key: "look", label: tr("الشارة والبانر", "Badge and banner") },
                { key: "password", label: tr("كلمة المرور", "Password") },
              ]}
            />
          </>
        )}
        {start === "view" && (
          <div {...tabPanel(tabsId, part)} hidden={editing}>
            {/* Only hidden while another part, or the picture, is open: what was written is still there on the way back. */}
            <div hidden={part !== "details"}>
              <MyDetails inSight={part === "details" && !editing} also={seeIt} onUnsaved={setUnsaved} />
            </div>
            {part === "look" && !editing && (
              <>
                <SpecialSection />
                {seeIt && <WindowFoot>{seeIt}</WindowFoot>}
              </>
            )}
            {part === "password" && !editing && <ChangePassword also={seeIt} />}
          </div>
        )}

        {editing && !picked && user.avatar_url && (
          <div className="mb-4 flex items-center gap-4">
            <span className="relative flex shrink-0">
              <Avatar user={user} size="xxl" />
              <CopyPictureButton url={user.avatar_url} name={tr("صورتك", "your picture")} className="absolute end-0 bottom-0" />
            </span>
            {confirmRemove ? (
              <div role="alert" className="flex flex-col items-start gap-2 text-sm">
                <p>{tr("أتريد إزالة صورتك؟ سيظهر الحرف الأول من اسمك بدلاً منها.", "Remove your picture? The first letter of your name shows instead.")}</p>
                <div className="flex gap-2">
                  <Button size="sm" className="bg-danger text-card hover:bg-danger hover:opacity-90" onClick={remove} disabled={busy}>
                    {tr("نعم، أزِلها", "Yes, remove it")}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setConfirmRemove(false)} disabled={busy}>
                    {tr("أبقِها", "Keep it")}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-start gap-2 text-sm text-muted">
                <p>{tr("يراها زملاؤك أينما ظهر اسمك: في المحادثات والمهام والتعليقات.", "Your colleagues see it wherever your name shows: chats, tasks and comments.")}</p>
                <Button size="sm" variant="secondary" onClick={() => setConfirmRemove(true)}>
                  <Trash2 size={15} aria-hidden="true" />
                  {tr("أزل الصورة", "Remove picture")}
                </Button>
              </div>
            )}
          </div>
        )}

        {editing && !picked && (
          <label
            htmlFor={fileId}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong bg-card-2 px-4 py-10 text-center transition-colors hover:bg-chip peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent",
              dropping && "bg-accent-soft",
            )}
          >
            <span className="flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
              <ImagePlus size={22} aria-hidden="true" />
            </span>
            <span className="font-medium">{tr("اسحب صورة إلى هنا، أو اخترها من جهازك", "Drag a picture here, or choose one from your device")}</span>
            <span className="text-sm text-muted">
              {tr(`JPEG أو PNG أو WebP، حتى ${PICTURE.maxPickBytes / 1024 / 1024} ميغابايت`, `JPEG, PNG or WebP, up to ${PICTURE.maxPickBytes / 1024 / 1024} MB`)}
            </span>
          </label>
        )}

        {editing && picked && crop && (
          <div className="flex flex-col gap-4">
            <PictureCropper picked={picked} crop={crop} onCrop={setCrop} />
            <p className="text-center text-sm text-muted sm:text-start">
              {tr("اسحب الصورة لتضعها في الدائرة، وكبّرها بالشريط.", "Drag the picture into the circle, and zoom with the slider.")}{" "}
              <button type="button" onClick={() => input.current?.click()} className="font-medium text-accent underline-offset-2 hover:underline">
                {tr("اختر صورة أخرى", "Choose another picture")}
              </button>
            </p>
          </div>
        )}

        {dropping && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent bg-card/90 font-medium text-accent-ink">
            {tr("أفلت الصورة هنا", "Drop the picture here")}
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
