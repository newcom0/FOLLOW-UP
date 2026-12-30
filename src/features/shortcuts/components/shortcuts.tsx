import { usePathname, useRouter } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { Caps, closeKeys, commandsFor, keysOf, openKeys, pageCommand, useChosenKeys, useCommand, useKeysOpen, useWaiting } from "@/shared/keys";
import { menuOf, navName } from "@/shared/lib/access";
import { useDesign } from "@/shared/lib/design";
import { useFmt } from "@/shared/lib/i18n";
import { lazyPart } from "@/shared/lib/lazy-part";
import { useOpenProfile, profileHref, closeProfile } from "@/shared/lib/people";
import { useUser } from "@/shared/lib/session";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { useToast } from "@/shared/ui";
import { Letters } from "./letters";

const KeysWindow = lazyPart(() => import("./keys-window").then((m) => m.KeysWindow));

/**
 * The site's shortcuts, once for every page: go to a page ("G" and its letter), open the chat of what is in front of one,
 * a letter on every button, and the window with all of them. `chatHere`: the chat of the project, team or person at an
 * address, and `mayHaveChat` whether there could be one (app/(signed-in)/lists.ts).
 */
export function Shortcuts({ chatHere, mayHaveChat }: { chatHere: (path: string) => Promise<string | null>; mayHaveChat: (path: string) => boolean }) {
  const { tr } = useFmt();
  const me = useUser();
  const live = useSiteLive();
  const design = useDesign();
  const router = useRouter();
  const path = usePathname();
  const profile = useOpenProfile();
  const toast = useToast();
  const open = useKeysOpen();
  const waiting = useWaiting();
  const chosen = useChosenKeys();
  const [letters, setLetters] = useState(false);

  const pages = useMemo(() => {
    const hidden = hiddenNavKeys(live, me);
    const all = menuOf(me).filter((n) => n.ready && !hidden.includes(n.key));
    const known = new Set(commandsFor(all).map((c) => c.key));
    return [
      ...all.map((n) => ({ command: pageCommand(n.key), href: n.href, ...navName(n, design) })),
      { command: pageCommand("notifications"), href: "/notifications", ar: "الإشعارات", en: "Notifications" },
    ].filter((p) => known.has(p.command));
  }, [live, me, design]);

  useCommand("keys", () => openKeys());
  useCommand("letters", () => setLetters(true));
  // Someone's profile lies over the page: it is them, not the page behind.
  const at = profile === null ? path : profileHref(profile);
  useCommand("chat-here", () => {
    // Another window (a form being filled) is not left for a chat.
    if (!mayHaveChat(at) || (profile === null && document.querySelector("dialog[open]"))) return false;
    chatHere(at)
      .then((key) => {
        if (!key) return toast(tr("لا محادثة لك هنا.", "There is no chat of yours here."), "info");
        closeProfile();
        router.push(`/chat/${key}`);
      })
      .catch(() => toast(tr("تعذّر فتح المحادثة الآن.", "Couldn't open the chat right now."), "danger"));
  });

  const keys = keysOf(chosen);
  const next = waiting ? pages.flatMap((p) => keys[p.command].filter((k) => k.startsWith(`${waiting} `)).map((k) => ({ ...p, letter: k.slice(waiting.length + 1) }))) : [];
  return (
    <>
      {pages.map((p) => (
        <GoTo key={p.command} command={p.command} href={p.href} />
      ))}
      {/* The first key of two was pressed: what may come after it. */}
      {next.length > 0 && (
        <div role="status" className="key-next">
          <Caps combo={waiting!} />
          <ul>
            {next.map((p) => (
              <li key={p.command}>
                <Caps combo={p.letter} />
                {tr(p.ar, p.en)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {letters && <Letters onDone={() => setLetters(false)} />}
      {open && (
        <Suspense>
          <KeysWindow onClose={closeKeys} pages={pages} />
        </Suspense>
      )}
    </>
  );
}

function GoTo({ command, href }: { command: string; href: string }) {
  const router = useRouter();
  useCommand(command, () => router.push(href));
  return null;
}
