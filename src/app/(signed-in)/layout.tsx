"use client";

// Every signed-in page: only for signed-in people, inside the site's frame (site.tsx). The folder name in brackets is a
// route group: it adds no part to the address. The start screen is in the HTML itself, and with the first script the
// design's parts and the page are asked for, all together (warm.tsx).
// BrowserOnly: nothing of the site is drawn on the server or with guessed values (the person, the language and the demo
// data are in the browser's storage), so a signed-in person never sees the sign-in page or the wrong language for a moment.
import { BrowserOnly } from "@/shared/lib/started";
import { StartScreen } from "@/shared/shell";
import { Site } from "./site";
import { warmStart } from "./warm";

const warm = warmStart();

export default function SignedInLayout({ children }: { children: React.ReactNode }) {
  return (
    <BrowserOnly first={<StartScreen />} after={warm}>
      <Site>{children}</Site>
    </BrowserOnly>
  );
}
