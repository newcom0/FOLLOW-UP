// A part of the phone (a sheet, a map) that for the website's styles is an element of the page: `.nd-win .win-part` is
// drawn as it should be in a sheet, though nothing here draws `.nd-win` itself. What it would inherit from the element
// (its colours, its letters) it does.
import { use, useMemo, type ReactNode } from "react";
import { HereCtx, boxHere } from "./element";
import { kindOf, type Kind, type Props } from "./kinds";

export interface As {
  tag: string;
  className?: string;
  /** Its attributes, and `style: { width }` for what is as wide as its box asks. */
  [name: string]: unknown;
}
/** Stands in these, the outer one first. `from`: in this and not in what is round it (a window over the page). */
export function Stand({ as, from, children }: { as: As[]; from?: Kind; children: ReactNode }) {
  const here = use(HereCtx), parent = from ?? here.kind, key = JSON.stringify(as);
  const at = useMemo(() => (JSON.parse(key) as As[]).reduce<Kind>((k, { tag, ...props }) => kindOf(k, tag, props as Props), parent), [key, parent]);
  return <HereCtx value={boxHere(at)}>{children}</HereCtx>;
}
/** The look of an element that the phone draws by its own means (its colours, its letters, its corners). */
export function useKindOf(as: As[], from?: Kind): Kind {
  const here = use(HereCtx), parent = from ?? here.kind, key = JSON.stringify(as);
  return useMemo(() => (JSON.parse(key) as As[]).reduce<Kind>((k, { tag, ...props }) => kindOf(k, tag, props as Props), parent), [key, parent]);
}
