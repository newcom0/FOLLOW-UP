// Words that stand in no line of text: the website may have them anywhere, the phone draws them only inside a Text. When
// a component turns out to draw such words, ./element.tsx draws it again as a line; until then (the same moment) the
// phone would count them as a part and draw none, and then put the next parts in wrong places, which stops the app.
// So such words are an empty part instead. index.ts imports this before anything is drawn.
import { getFabricUIManager } from "react-native/Libraries/ReactNative/FabricUIManager";

interface Fiber {
  tag: number;
  type: unknown;
  return: Fiber | null;
}
type CreateNode = (tag: number, name: string, root: number, props: object, fiber: Fiber) => unknown;

const HOST = 5;
const inText = (f: Fiber | null): boolean => {
  for (let p = f?.return ?? null; p; p = p.return) if (p.tag === HOST) return typeof p.type === "string" && /text/i.test(p.type);
  return false;
};
const NOTHING = { position: "absolute", width: 0, height: 0, pointerEvents: "none", collapsable: false };

const ui = getFabricUIManager() as unknown as { createNode: CreateNode } | null;
if (ui) {
  const create = ui.createNode;
  const value: CreateNode = (tag, name, root, props, fiber) => (name === "RCTRawText" && !inText(fiber) ? create(tag, "RCTView", root, NOTHING, fiber) : create(tag, name, root, props, fiber));
  Object.defineProperty(ui, "createNode", { value, configurable: true, writable: true });
}
