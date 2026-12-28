import { BRAND } from "@/shared/lib/brand";

/**
 * What a signed-in page shows from its first moment, before any script is here: the site's name inside the ring of the
 * map's home, with one node going round it (app/start.css). It is in the HTML itself, where the language is not known
 * yet: both names are, and the start-up script's <html lang> shows the right one. Before it, a slow phone looked at an
 * empty page until the whole site had been downloaded.
 */
export function StartScreen() {
  return (
    <div className="start">
      <div className="start-ring">
        <i aria-hidden="true" />
        <p lang="ar" dir="rtl">
          {BRAND.ar}
        </p>
        <p lang="en" dir="ltr">
          {BRAND.en}
        </p>
      </div>
    </div>
  );
}
