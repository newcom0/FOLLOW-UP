// The things of `react-dom` that the website's code uses.
export { createPortal } from "@/html/portal";
export const flushSync = <T>(fn: () => T): T => fn();
export { unstable_batchedUpdates } from "react-native";
