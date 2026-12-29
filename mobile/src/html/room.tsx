// An element that others draw into (`createPortal(what, el)`), and may write marks on (`el.toggleAttribute("data-full")`).
// What it knows is kept by who draws it: a mark may move it to another row of its grid, and there it is a new element.
import { useCallback, useState } from "react";
import { hostOf } from "./hosts";
import { giveRoom, makeRoom, RoomView } from "./portal";

const Div = hostOf("div") as unknown as React.FC<Record<string, unknown>>;

/** The element (null until it is there), and what `<RoomBox>` needs. */
export function useRoomBox() {
  const [room] = useState(makeRoom);
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [control] = useState(() => ({
    activate() {},
    write: (name: string, value: string | null) =>
      setMarks((old) => {
        if ((old[name] ?? null) === value) return old;
        const { [name]: _, ...rest } = old;
        return value === null ? rest : { ...rest, [name]: value };
      }),
  }));
  const keep = useCallback(
    (now: HTMLElement | null) => {
      if (!now) return;
      giveRoom(now, room);
      setEl(now);
    },
    [room],
  );
  return { el, box: { room, marks, control, keep } };
}
export function RoomBox({ className, box: { room, marks, control, keep } }: { className?: string; box: ReturnType<typeof useRoomBox>["box"] }) {
  return (
    <Div ref={keep} className={className} {...marks} __v={control}>
      <RoomView room={room} />
    </Div>
  );
}
/** Its place in a grid may change with its marks. */
RoomBox.moves = true;
