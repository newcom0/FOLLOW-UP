// The quick search feature's front door (Ctrl+K anywhere): others import only from here.
export { searchApi, type SearchApi } from "./api";
export { QuickSearch } from "./components/quick-search";
export { CodeLink } from "./components/code-link";
export { KindIcon } from "./components/kind-icon";
export { inPieces, KINDS } from "./rules";
export { useSearch } from "./use-search";
export type * from "./types";
