// A link that opens the app: "followup://tasks/12" (or "followup:///tasks/12") is the website's "/tasks/12".
import { Linking } from "react-native";
import { getSessionUser } from "@/shared/lib/session";
import { follow } from "@/shared/phone/address";

export function pathOfLink(url: string | null | undefined): string | null {
  const m = /^followup:\/\/\/?([^?#]*)([?#].*)?$/.exec(url ?? "");
  return m ? `/${m[1].replace(/^\/+|\/+$/g, "")}${m[2] ?? ""}` : null;
}
const open = (url: string | null | undefined) => {
  const path = pathOfLink(url);
  if (path && path !== "/" && getSessionUser()) follow(path);
};
/** The link that started the app, then those pressed while it is open. */
export function hearLinks() {
  void Linking.getInitialURL().then(open);
  Linking.addEventListener("url", ({ url }) => open(url));
}
