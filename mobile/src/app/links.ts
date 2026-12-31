// A link that opens the app: "followup://tasks/12" (or "followup:///tasks/12") is the website's "/tasks/12".
import { Linking } from "react-native";
import { notMapFirst } from "@/shared/lib/map-first";
import { followOrSignIn } from "@/shared/pwa";

export function pathOfLink(url: string | null | undefined): string | null {
  const m = /^followup:\/\/\/?([^?#]*)([?#].*)?$/.exec(url ?? "");
  return m ? `/${m[1].replace(/^\/+|\/+$/g, "")}${m[2] ?? ""}` : null;
}
const open = (url: string | null | undefined) => {
  const path = pathOfLink(url);
  if (path && path !== "/") followOrSignIn(path);
};
/** The link that started the app, then those pressed while it is open. */
export function hearLinks() {
  void Linking.getInitialURL().then((url) => {
    if (pathOfLink(url)) notMapFirst();
    open(url);
  });
  Linking.addEventListener("url", ({ url }) => open(url));
}
