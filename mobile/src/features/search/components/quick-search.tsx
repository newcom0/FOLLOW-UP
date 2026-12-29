// The website's quick search. There it is a small box over the page; on a phone it is a page of its own: the line to write
// in on top with the keyboard up at once, the results in all the room over the keyboard, and Back closes it.
import { cloneElement, useEffect, useLayoutEffect, useRef, type ReactElement, type ReactNode } from "react";
import { usePlace } from "@/shared/phone/address";
import { useFmt } from "@/shared/lib/i18n";
import { QuickSearch as Search } from "@web/features/search/components/quick-search";

type El = ReactElement<{ children?: ReactNode; "aria-label"?: string }>;
type Win = { showModal(): void };

export function QuickSearch() {
  const { tr } = useFmt();
  // The button, and while it is open the dimmed page with the box: the line, the results, one line under them.
  const [button, veil] = (Search() as ReactElement<{ children: [ReactNode, El | false] }>).props.children;
  if (!veil) return <>{button}</>;
  const box = veil.props.children as El, [line, results, says] = box.props.children as [El, ReactNode, El];
  const [, , x] = line.props.children as [ReactNode, ReactNode, ReactElement<{ onClick: () => void }>];
  // A phone has no arrows and no Escape to tell of.
  const keys = says.props.children === tr("↑ ↓ للتنقل · Enter للفتح · Esc للإغلاق", "↑ ↓ to move · Enter to open · Esc to close");
  return (
    <>
      {button}
      <Page name={box.props["aria-label"]} close={x.props.onClick}>
        {line}
        {results}
        {!keys && cloneElement(says)}
      </Page>
    </>
  );
}

function Page({ name, close, children }: { name?: string; close: () => void; children: ReactNode }) {
  const win = useRef<HTMLDialogElement>(null), { path } = usePlace(), openedAt = useRef(path);
  useLayoutEffect(() => (win.current as Win | null)?.showModal(), []);
  // The keyboard comes when the window is there: the website's own call is before that.
  useEffect(() => {
    const t = setTimeout(() => win.current?.querySelector("input")?.focus(), 60);
    return () => clearTimeout(t);
  }, []);
  // A page opened under it (an alert was pressed): that is what the person wants to see now.
  useEffect(() => {
    if (path !== openedAt.current) close();
  }, [path]);
  return (
    <dialog ref={win} aria-label={name} onClose={close} className="search-page">
      {children}
    </dialog>
  );
}
