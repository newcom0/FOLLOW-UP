// `<table>` on the phone: React Native has none. Every cell is first drawn as wide as what is in it, then each column
// gets the width of its widest cell, before anything is seen. What is left over is shared out; when there is too little,
// the columns whose words may go to a second line give way, and the rest is reached by scrolling sideways, as on the web.
import { Children, createContext, Fragment, isValidElement, use, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { draw, HereCtx, RoomAcross } from "./element";
import { lookOf } from "./events";
import { kindOf, type Kind, type Props } from "./kinds";

interface Box {
  children: Iterable<Box>;
  getBoundingClientRect(): { left: number; right: number; width: number };
}
interface Seen {
  el: () => Box | null;
  col: number;
  span: number;
  /** Its words may go to a second line. */
  soft: boolean;
}
interface Table {
  cells: Set<Seen>;
  widths: number[] | null;
}
const TableCtx = createContext<Table | null>(null);
const ColCtx = createContext(0);
/** No column is pressed under this. */
const LEAST = 84;
/** How far into a cell its words reach that stay on one line: a column never gets narrower than that. */
function reach(cell: Box): number {
  const k = lookOf(cell) as Kind | undefined, own = cell.getBoundingClientRect(), pad = ["paddingLeft", "paddingRight"].map((p) => Number(k?.box[p] ?? k?.box.padding ?? 0) || 0);
  let far = 0;
  const each = (el: Box) => {
    for (const c of el.children) {
      const look = lookOf(c) as Kind | undefined;
      if (look?.raw.textOverflow === "ellipsis") continue;
      if (look?.raw.whiteSpace === "nowrap") {
        const at = c.getBoundingClientRect();
        far = Math.max(far, k?.dir === "rtl" ? own.right - at.left + pad[0] : at.right - own.left + pad[1]);
      } else each(c);
    }
  };
  each(cell);
  return Math.min(own.width, Math.ceil(far)) + 0.5;
}

function shareOut(cells: Iterable<Seen>, room: number, fills: boolean): number[] {
  const most: number[] = [], soft: boolean[] = [], wide: Seen[] = [], width = new Map<Seen, number>(), every = [...cells];
  for (const c of every) {
    // (A little more than it says: words that just fit are cut when a box is rounded down.)
    const w = Math.ceil(c.el()?.getBoundingClientRect().width ?? 0) + 0.5;
    width.set(c, w);
    if (c.span > 1) wide.push(c);
    else {
      most[c.col] = Math.max(most[c.col] ?? 0, w);
      if (c.soft && w > LEAST) soft[c.col] = true;
    }
  }
  for (const c of wide) {
    let own = 0;
    for (let i = c.col; i < c.col + c.span; i++) own += most[i] ??= 0;
    const more = (width.get(c)! - own) / c.span;
    if (more > 0 && !c.soft) for (let i = c.col; i < c.col + c.span; i++) most[i] += more;
  }
  for (let i = 0; i < most.length; i++) most[i] ??= 0;
  const all = most.reduce((s, w) => s + w, 0), over = all - room;
  if (over > 0) {
    const least: number[] = [];
    for (const c of every) if (c.span === 1 && soft[c.col]) least[c.col] = Math.max(least[c.col] ?? LEAST, c.soft && c.el() ? reach(c.el()!) : width.get(c)!);
    const give = most.map((w, i) => (soft[i] ? Math.max(0, w - least[i]) : 0)), can = give.reduce((s, w) => s + w, 0);
    return can > 0 ? most.map((w, i) => w - give[i] * Math.min(1, over / can)) : most;
  }
  // As a browser does: what is left goes to each by its own width.
  return fills && all > 0 ? most.map((w) => w + (-over * w) / all) : most;
}

export function TableBox(props: Props) {
  const here = use(HereCtx), across = use(RoomAcross), me = useRef<{ getBoundingClientRect(): { width: number } }>(null);
  const [now, setNow] = useState<{ of: unknown; room: number; table: Table }>(() => ({ of: props.children, room: across, table: { cells: new Set(), widths: null } }));
  // Something else is in it, or it has another room: measured again.
  let table = now.table;
  if (now.of !== props.children || now.room !== across) {
    table = { cells: new Set(), widths: null };
    setNow({ of: props.children, room: across, table });
  }
  const k = kindOf(here.kind, "table", props), fills = k.box.width !== undefined;
  useLayoutEffect(() => {
    if (table.widths || !table.cells.size) return;
    const room = across || me.current?.getBoundingClientRect().width || k.env.vw;
    const widths = shareOut(table.cells, room, fills);
    setNow((n) => (n.table === table ? { ...n, table: { cells: table.cells, widths } } : n));
  });
  const own = { ...(props.style as object) } as Record<string, unknown>;
  if (table.widths) own.width = table.widths.reduce((s, w) => s + w, 0);
  else own.opacity = 0;
  return (
    <TableCtx value={table}>
      <Drawn tag="table" props={{ ...props, ref: me, style: own }} />
    </TableCtx>
  );
}
const Drawn = ({ tag, props }: { tag: string; props: Props }) => draw(tag, props);

/** Each cell of a row knows its column; a component that draws a cell is one too. */
export function RowBox(props: Props) {
  let at = 0;
  const cells = (list: ReactNode): ReactNode[] =>
    Children.toArray(list).flatMap((n) => {
      if (!isValidElement(n)) return [];
      const el = n as ReactElement<Props>;
      if (el.type === Fragment) return cells(el.props.children as ReactNode);
      const col = at;
      at += Number(el.props.colSpan ?? 1) || 1;
      return (
        <ColCtx key={el.key} value={col}>
          {el}
        </ColCtx>
      );
    });
  return draw("tr", { ...props, children: cells(props.children as ReactNode) });
}

export function CellBox(tag: "td" | "th") {
  return function Cell(props: Props) {
    const table = use(TableCtx), col = use(ColCtx), here = use(HereCtx), el = useRef<Box | null>(null);
    const span = Number(props.colSpan ?? 1) || 1, k = kindOf(here.kind, tag, props), soft = k.down.whiteSpace !== "nowrap";
    useLayoutEffect(() => {
      if (!table || table.widths) return;
      const own: Seen = { el: () => el.current, col, span, soft };
      table.cells.add(own);
      return () => void table.cells.delete(own);
    }, [table, col, span, soft]);
    let width: number | undefined;
    if (table?.widths) for (let i = col, all = 0; i < col + span; i++) width = all += table.widths[i] ?? 0;
    return <Drawn tag={tag} props={{ ...props, ref: el, style: { ...(props.style as object), width } }} />;
  };
}
