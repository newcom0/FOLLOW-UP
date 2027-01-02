import { useEffect } from "react";
import { useFromAccount } from "@/shared/lib/in-account";
import { bringFolders } from "../folders";
import { bringPriorities, sendPriorities } from "../kept-sync";

// No net, or not on the server: this browser's own copy stays as it is.
const bring = () => {
  void bringFolders().catch(() => {});
  void bringPriorities().catch(() => {});
};

/** The person's folders and priorities as the account has them. Mounted once (app/(signed-in)/background.tsx). */
export function KeptWithAccount() {
  useFromAccount(bring);
  useEffect(sendPriorities, []);
  return null;
}
