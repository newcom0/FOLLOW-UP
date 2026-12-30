// The root layout: the one HTML page around every address (Next.js App Router). It runs on the server, so it only
// writes the page's frame: language, direction, the title, the font and styles, and the start-up script.
import "@fontsource-variable/readex-pro"; // the font (board D), served from our own files, Arabic and Latin
import "./emoji-font.css";
import "./styles.css";
import "./start.css";
import "./nodes.css";
import "./windows.css";
import "./board.css";
import "./window-names.css";
import "./presence.css";
import "./profile.css";
import "./account.css";
import "./row-life.css";
import "./overview.css";
import "./chat.css";
import "./nodes-dashboard.css";
import "./moves.css";
import "./page-in.css";
import "./front-door.css";
import "./worlds.css";
import "./looks.css";
import "./world-babylon.css";
import "./world-christmas.css";
import "./world-halloween.css";
import "./world-iraq.css";
import "./world-cyberpunk.css";
import "./world-mafia.css";
import "./world-baghdad.css";
import "./world-galaxy.css";
import "./world-glow.css";
import "./glance.css";
import "./marked.css";
import "./folders.css";
import "./music.css";
import "./theme-reminder.css";
import "./shortcuts.css";
import type { Metadata, Viewport } from "next";
import { BOOT_SCRIPT } from "@/shared/lib/boot";
import { BRAND, iconFile } from "@/shared/lib/brand";
import { Providers } from "./providers";

// No `title` here on purpose: Next.js would write it into the page a moment after the page sets its own title
// (usePageTitle), and the tab would show only the platform's name. The <title> below is in the first HTML instead.
// The installed app (src/app/manifest.ts): iPhone and iPad read these tags instead of the manifest: open in its own
// window, its name under the icon, the icon itself, and a plain status bar above the page (the page starts below it).
export const metadata: Metadata = {
  description: "منصة الشركة لإدارة المشاريع والمهام والفرق ومتابعة الإنجاز",
  applicationName: BRAND.ar,
  appleWebApp: { capable: true, title: BRAND.ar, statusBarStyle: "default" },
  // `icons` here replaces the icon Next.js would link from app/icon.svg, so the browser tab icon is listed too (else the
  // tab shows the browser's plain globe): the mark as SVG, and a PNG for browsers that don't take SVG icons.
  icons: {
    icon: [
      { url: iconFile("icon.svg"), type: "image/svg+xml" },
      { url: iconFile("icons/icon-192.png"), sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: iconFile("icons/apple-touch-icon.png"), sizes: "180x180", type: "image/png" }],
  },
  other: { "apple-mobile-web-app-capable": "yes" },
};

// "cover": the page may draw under the notch and the home bar; the frame keeps its content inside the safe area
// (env(safe-area-inset-*) in app/styles.css and the top bar).
export const viewport: Viewport = {
  viewportFit: "cover",
  // Black on white's paper; another look puts its own here (shared/lib/look.ts).
  themeColor: "#f5f5f5",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Arabic and right to left by default. The script switches to the saved language and look before the first paint,
    // so it changes <html> before React starts: suppressHydrationWarning tells React that is expected.
    <html lang="ar" dir="rtl" data-design="nodes" suppressHydrationWarning>
      <head>
        <title>{BRAND.ar}</title>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body className="min-h-dvh antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
