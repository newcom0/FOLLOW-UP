// Where a message's menu and its row of reactions open (message-item.tsx). Plain numbers, tested in
// tests/unit/chat-popup-place.test.ts.

/** Between the menu and the message (its margin), and the least left between it and the list's edge. */
const MARGIN = 4, GAP = 8;

type Span = { top: number; bottom: number };

/**
 * Above the message; under it when the list has no room above. With no room under it either (a short list on a phone, a
 * very tall message) it slides up over the message, `lift` pixels, so every row of it can be pressed.
 */
export function popupPlace(message: Span, list: Span, height: number): { below: boolean; lift: number } {
  const need = height + GAP;
  if (message.top - list.top >= need) return { below: false, lift: 0 };
  const missing = need - (list.bottom - message.bottom);
  const most = message.bottom + MARGIN - list.top;
  return { below: true, lift: Math.round(Math.max(0, Math.min(missing, most))) };
}
