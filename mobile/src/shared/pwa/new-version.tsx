// The app renews itself. Each change on the website's `main` also makes an update for the app (scripts/publish-update.mjs).
// A moment after the start, and when somebody comes back to the app, it asks for one, downloads it unseen, and then says
// so with the website's own bar. Whoever does not press has it at the next start.
import { RefreshCw, X } from "lucide-react";
import { useEffect, useState } from "react";
import * as Updates from "expo-updates";
import { useFmt } from "@/shared/lib/i18n";
import { startHereAgain } from "@/shared/phone/address";

const FIRST = 5_000, EVERY = 10 * 60_000;
/** The code this app runs now; nothing while it is still the code of its install file. */
const running = () => (Updates.manifest as { metadata?: { content?: string } }).metadata?.content;

/** "ready": something new is on the phone. "install": this app lacks a part that the new code needs (scripts/native.js). */
async function look(): Promise<"ready" | "install" | null> {
  const answer = await fetch(`${process.env.EXPO_PUBLIC_UPDATES}/latest.json`, { cache: "no-store" });
  if (!answer.ok) return null;
  const latest = (await answer.json()) as { runtimeVersion: string; content: string; versionCode: number };
  if (latest.runtimeVersion !== Updates.runtimeVersion) return latest.versionCode > Number(process.env.EXPO_PUBLIC_APP_CODE) ? "install" : null;
  if (latest.content === running() || !(await Updates.checkForUpdateAsync()).isAvailable) return null;
  return (await Updates.fetchUpdateAsync()).isNew ? "ready" : null;
}

let asked = 0;
export function NewVersion() {
  const { tr } = useFmt();
  const [found, setFound] = useState<"ready" | "install" | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!Updates.isEnabled) return;
    const ask = () => {
      if (document.hidden || Date.now() - asked < EVERY) return;
      asked = Date.now();
      // (No connection: the next time.)
      look().then((what) => what && setFound(what), () => {});
    };
    const first = setTimeout(ask, FIRST);
    document.addEventListener("visibilitychange", ask);
    return () => {
      clearTimeout(first);
      document.removeEventListener("visibilitychange", ask);
    };
  }, []);
  if (!found) return null;
  const reload = () => {
    setBusy(true);
    startHereAgain();
    Updates.reloadAsync().catch(() => setBusy(false));
  };
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4">
      <div role="status" className="menu-pop pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-line bg-card py-2 ps-4 pe-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
          <RefreshCw size={15} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1 text-sm">
          {found === "ready" ? tr("نسخة جديدة من التطبيق جاهزة.", "A new version of the app is ready.") : tr("يوجد إصدار أحدث من التطبيق. اطلب ملف التثبيت الجديد.", "There is a newer app. Ask for its install file.")}
        </span>
        {found === "ready" && (
          <button type="button" onClick={reload} disabled={busy} className="h-9 shrink-0 rounded-xl bg-accent px-3.5 text-sm font-semibold text-on-accent disabled:opacity-60">
            {busy ? tr("جارٍ التحميل…", "Loading…") : tr("أعد التشغيل", "Restart")}
          </button>
        )}
        <button type="button" onClick={() => setFound(null)} aria-label={tr("لاحقاً", "Later")} className="rounded-full p-1.5 text-muted">
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
