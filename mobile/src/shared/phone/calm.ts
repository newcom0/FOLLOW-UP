// "Remove animations", in the phone's own settings: is it on now? (The website asks the same with matchMedia.)
import { useSyncExternalStore } from "react";

const asked = window.matchMedia("(prefers-reduced-motion: reduce)");
const hear = (tell: () => void) => (asked.addEventListener("change", tell), () => asked.removeEventListener("change", tell));
export const useCalm = () => useSyncExternalStore(hear, () => asked.matches);
