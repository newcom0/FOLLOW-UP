import type { User } from "@/shared/api/types";
import { isBannerKey, isSpecial, SPECIAL_BANNERS } from "@/shared/lib/special";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { CopyPictureButton } from "./copy-picture";

/** The CSS background of a banner design, by its key (the first design for an unknown one). */
export const bannerCss = (key: string) => (SPECIAL_BANNERS.find((b) => b.key === key) ?? SPECIAL_BANNERS[0]).css;

/**
 * The band at the top of a person's card (shared/lib/special.ts). A special member's: the design or the picture they
 * picked (the first design when none). Anyone else's: a plain band in the site's colours. Decoration only: hidden from
 * screen readers.
 */
/** `copyable`: a member's own picture gets a copy button in its corner (19 December 2026: pictures can be copied everywhere). */
export function ProfileBanner({ person, className, copyable }: { person: Pick<User, "role" | "special_member" | "banner">; className?: string; copyable?: boolean }) {
  const { tr } = useFmt();
  const special = isSpecial(person);
  const banner = special ? (person.banner ?? SPECIAL_BANNERS[0].key) : undefined;
  const picture = banner && !isBannerKey(banner) ? banner : undefined;
  const band = (
    <div
      aria-hidden="true"
      className={cn("relative overflow-hidden", !special && "bg-gradient-to-l from-accent-soft to-chip", className)}
      style={banner && !picture ? { background: bannerCss(banner) } : undefined}
    >
      {/* A plain <img>: the picture is already small (960×320) and may be a "data:" link in the demo. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {picture && <img src={picture} alt="" className="absolute inset-0 size-full object-cover" />}
      {/* A soft light from one corner and a fine sheen, so a design reads as a surface and not a flat colour. */}
      {special && !picture && (
        <span className="absolute inset-0 bg-[radial-gradient(120%_90%_at_85%_0%,rgba(255,255,255,0.28),transparent_55%),repeating-linear-gradient(115deg,rgba(255,255,255,0.05)_0_2px,transparent_2px_9px)]" />
      )}
    </div>
  );
  if (!copyable || !picture) return band;
  return (
    <div className="group relative">
      {band}
      <CopyPictureButton url={picture} name={tr("صورة البانر", "the banner picture")} className="absolute end-2 top-2 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100" />
    </div>
  );
}
