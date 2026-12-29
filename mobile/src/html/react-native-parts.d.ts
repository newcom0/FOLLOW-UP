// A part of React Native without types of its own: whether what is drawn stands inside a line of text.
declare module "react-native/Libraries/Text/TextAncestorContext" {
  import type { Context } from "react";
  const TextAncestor: Context<boolean>;
  export default TextAncestor;
}
// The renderer's own list of what it asks of the phone (./loose-words.ts changes one of them).
declare module "react-native/Libraries/ReactNative/FabricUIManager" {
  export function getFabricUIManager(): object | null;
}
// Which drawn element a part of React's own tree has.
declare module "react-native/Libraries/ReactNative/RendererProxy" {
  export function getPublicInstanceFromInternalInstanceHandle(part: never): object | null;
}
