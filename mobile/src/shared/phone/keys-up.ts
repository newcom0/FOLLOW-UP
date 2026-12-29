// The keyboard for a field that the page itself goes to (a new task's name, the search). In a window that is only just
// coming up Android takes the field but not its wish for the keyboard: it is said again until the window is there.
import { codegenNativeCommands, Keyboard, Platform, TextInput } from "react-native";

type Field = NonNullable<ReturnType<typeof TextInput.State.currentlyFocusedInput>>;
const commands = codegenNativeCommands<{ focus: (field: Field) => void }>({ supportedCommands: ["focus"] });
/** For two seconds at most: with keys of its own (a tablet with a keyboard) none comes up. */
const EVERY = 200, TIMES = 10;

/** After a voice message the page goes back to its text box. With real keys that is right; on a phone nobody asked to write. */
let down = 0;
export const keysStayDown = () => void (down = performance.now() + 500);
export const keysAreDown = () => performance.now() < down;

/** Returns what stops it. A field that was left in between is left alone. */
export function askForKeys(field: () => unknown): () => void {
  if (Platform.OS !== "android") return () => {};
  let left = TIMES;
  const t = setInterval(() => {
    const at = TextInput.State.currentlyFocusedInput();
    if (!at || at !== field() || Keyboard.isVisible() || !left--) return clearInterval(t);
    commands.focus(at);
  }, EVERY);
  return () => clearInterval(t);
}
