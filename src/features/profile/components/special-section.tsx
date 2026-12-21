import { Check, ImagePlus, LoaderCircle, Lock, Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { firstPicture, usePasteFiles } from "@/shared/lib/paste-files";
import { updateSessionUser, useUser } from "@/shared/lib/session";
import { BANNER_PICTURE, isBannerKey, isSpecial, SPECIAL_BADGES, SPECIAL_BANNERS } from "@/shared/lib/special";
import { cn } from "@/shared/lib/utils";
import { BadgeIcon, badgeOf, bannerCss, Emoji, errorText, useBadgeName, useToast } from "@/shared/ui";
import { profileApi } from "../api";
import { makeBanner, readPicture } from "../picture";
import { PICTURE, PICTURE_ACCEPT } from "../rules";

/**
 * "My profile" → a special member's own look (docs/backend.md section 21.1): the badge next to their name, and the
 * banner on their card, one of eight designs or a picture of their own. Each choice is saved at once. Someone who is
 * not a member sees that it is locked, and where to read how to earn it.
 */
export function SpecialSection() {
  const user = useUser();
  const { tr } = useFmt();
  const toast = useToast();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const badgeName = useBadgeName();
  const run = async (what: string, call: () => Promise<Parameters<typeof updateSessionUser>[0]>, done: string) => {
    setBusy(what);
    setError(null);
    try {
      updateSessionUser(await call());
      toast(done);
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(null);
    }
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!PICTURE.types.includes(file.type)) return setError(tr("اختر صورة بصيغة JPEG أو PNG أو WebP.", "Choose a JPEG, PNG or WebP picture."));
    if (file.size > BANNER_PICTURE.maxPickBytes)
      return setError(tr("الصورة أكبر من 8 ميغابايت. اختر صورة أصغر.", "The picture is bigger than 8 MB. Choose a smaller one."));
    const read = await readPicture(file);
    if (!read) return setError(tr("تعذّرت قراءة هذه الصورة، فقد تكون تالفة. جرّب صورة أخرى.", "This picture can't be read; it may be damaged. Try another one."));
    try {
      await run("picture", async () => profileApi.setMyBanner(await makeBanner(read)), tr("حُفظ البانر.", "Your banner is saved."));
    } finally {
      URL.revokeObjectURL(read.url);
    }
  };

  const part = useRef<HTMLElement>(null);
  usePasteFiles(part, (pasted) => void upload(firstPicture(pasted)), isSpecial(user) && busy === null);

  if (!isSpecial(user))
    return (
      <section aria-labelledby={`${id}-h`} className="flex items-start gap-3 rounded-xl border border-dashed border-line-strong bg-card-2 p-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-chip text-muted">
          <Lock size={16} aria-hidden="true" />
        </span>
        <div className="flex flex-col gap-1">
          <h3 id={`${id}-h`} className="font-medium">
            {tr("الشارة والبانر", "Badge and banner")}
          </h3>
          <p className="text-sm text-muted">
            {tr(
              "للأعضاء المميّزين: شارة بجانب اسمك وبانر خاص على بطاقتك. زر الجوهرة في الشريط العلوي يشرح كيف تحصل عليها.",
              "For special members: a badge next to your name and a banner of your own on your card. The gem button in the top bar says how to earn it.",
            )}
          </p>
        </div>
      </section>
    );

  const badge = badgeOf(user);
  const banner = user.banner ?? SPECIAL_BANNERS[0].key;
  const picture = !isBannerKey(banner) ? banner : null;

  return (
    <section ref={part} aria-labelledby={`${id}-h`} className="relative overflow-hidden rounded-xl border border-[#e7bf6a]/60 bg-card-2 p-4">
      <h3 id={`${id}-h`} className="flex items-center gap-1.5 font-medium">
        <Emoji emoji="💎" className="size-4" />
        {tr("عضويتك المميّزة", "Your special membership")}
      </h3>
      <p className="mt-1 text-sm text-muted">
        {tr(
          "ما يراه زملاؤك: الشارة بجانب اسمك، والبانر حين يضغطون على اسمك.",
          "What your colleagues see: the badge next to your name, and the banner when they press your name.",
        )}
      </p>

      <div role="radiogroup" aria-label={tr("الشارة", "Badge")} className="mt-3 flex flex-wrap gap-2">
        {SPECIAL_BADGES.map((b) => (
          <button
            key={b}
            type="button"
            role="radio"
            aria-checked={b === badge}
            aria-label={tr(`الشارة ${badgeName(b)}`, `Badge ${badgeName(b)}`)}
            disabled={busy !== null}
            onClick={() => b !== badge && run("badge", () => profileApi.setMySpecial({ badge: b }), tr("حُفظت الشارة.", "Your badge is saved."))}
            className={cn(
              "flex size-11 items-center justify-center rounded-xl border bg-card transition-[transform,border-color] hover:-translate-y-0.5 disabled:cursor-wait",
              b === badge ? "border-[#c99a2e] ring-2 ring-[#e7bf6a]/60" : "border-line hover:border-line-strong",
            )}
          >
            <BadgeIcon badge={b} className="size-6" />
          </button>
        ))}
      </div>

      <p className="mt-4 text-sm font-medium">{tr("البانر", "Banner")}</p>
      <div role="radiogroup" aria-label={tr("البانر", "Banner")} className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
        {SPECIAL_BANNERS.map((b) => {
          const on = b.key === banner;
          return (
            <button
              key={b.key}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={tr(`البانر ${b.ar}`, `Banner ${b.en}`)}
              title={tr(b.ar, b.en)}
              disabled={busy !== null}
              onClick={() => !on && run("banner", () => profileApi.setMySpecial({ banner: b.key }), tr("حُفظ البانر.", "Your banner is saved."))}
              style={{ background: bannerCss(b.key) }}
              className={cn(
                "relative h-12 rounded-lg transition-transform hover:-translate-y-0.5 disabled:cursor-wait",
                on ? "ring-2 ring-[#e7bf6a] ring-offset-2 ring-offset-card-2" : "ring-1 ring-black/10",
              )}
            >
              {on && (
                <span className="absolute end-1 top-1 flex size-5 items-center justify-center rounded-full bg-white text-[#4c2a9e] shadow">
                  <Check size={12} strokeWidth={3} aria-hidden="true" />
                </span>
              )}
            </button>
          );
        })}
        {/* A picture of their own: the last tile, showing it once there is one. */}
        <label
          htmlFor={`${id}-file`}
          className={cn(
            "relative flex h-12 cursor-pointer items-center justify-center gap-1 overflow-hidden rounded-lg border border-dashed border-line-strong bg-card text-xs font-medium text-muted transition-colors hover:bg-chip",
            picture && "border-solid ring-2 ring-[#e7bf6a] ring-offset-2 ring-offset-card-2",
          )}
        >
          {picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={picture} alt="" className="absolute inset-0 size-full object-cover" />
          ) : busy === "picture" ? (
            <LoaderCircle size={16} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          ) : (
            <>
              <ImagePlus size={15} aria-hidden="true" />
              {tr("صورة", "Picture")}
            </>
          )}
          <span className="sr-only">{picture ? tr("غيّر صورة البانر", "Change the banner picture") : tr("ارفع صورة للبانر", "Upload a banner picture")}</span>
        </label>
        <input
          ref={input}
          id={`${id}-file`}
          type="file"
          accept={PICTURE_ACCEPT}
          className="sr-only"
          disabled={busy !== null}
          onChange={(e) => {
            void upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      <p className="mt-2 text-xs text-muted">
        {tr("صورة عريضة تناسب أكثر (3 إلى 1)، JPEG أو PNG أو WebP حتى 8 ميغابايت.", "A wide picture fits best (3 to 1): JPEG, PNG or WebP, up to 8 MB.")}
        {picture && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => run("remove", () => profileApi.removeMyBanner(), tr("أُزيلت صورة البانر.", "The banner picture is removed."))}
            className="ms-2 inline-flex items-center gap-1 font-medium text-danger hover:underline"
          >
            <Trash2 size={12} aria-hidden="true" />
            {tr("أزل الصورة", "Remove the picture")}
          </button>
        )}
      </p>

      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
