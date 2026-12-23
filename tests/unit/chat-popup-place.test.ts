// A message's menu is always whole inside the list of messages (23 December 2026: with the "Pin" row it was cut at the
// bottom of the short list the planets design has on a phone).
import { describe, expect, it } from "vitest";
import { popupPlace } from "@/features/chat/components/popup-place";

const list = { top: 100, bottom: 500 };
/** Where the menu's box ends up, as message-item.tsx draws it: 4 px from the message, moved up by `lift`. */
const box = (message: { top: number; bottom: number }, height: number, within = list) => {
  const at = popupPlace(message, within, height);
  const top = at.below ? message.bottom + 4 - at.lift : message.top - 4 - height;
  return { ...at, top, bottom: top + height };
};

describe("where a message's menu opens", () => {
  it("opens above the message when there is room", () => {
    expect(popupPlace({ top: 300, bottom: 340 }, list, 150)).toEqual({ below: false, lift: 0 });
  });

  it("opens under a message near the top", () => {
    expect(popupPlace({ top: 120, bottom: 160 }, list, 150)).toEqual({ below: true, lift: 0 });
  });

  it("slides over the message when neither side has room", () => {
    const short = { top: 100, bottom: 360 };
    const at = box({ top: 170, bottom: 265 }, 150, short);
    expect(at.below).toBe(true);
    expect(at.lift).toBeGreaterThan(0);
    expect(at.top).toBeGreaterThanOrEqual(short.top);
    expect(at.bottom).toBeLessThanOrEqual(short.bottom);
  });

  it("stays inside for a message taller than the list, and never goes over its top", () => {
    const tall = box({ top: -200, bottom: 900 }, 150);
    expect(tall.top).toBeGreaterThanOrEqual(list.top);
    expect(tall.bottom).toBeLessThanOrEqual(list.bottom);
    // A list too short for the whole menu: its first row is what stays in sight.
    expect(box({ top: 110, bottom: 150 }, 150, { top: 100, bottom: 200 }).top).toBe(100);
  });
});
