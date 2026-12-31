import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, errorText, useToast, WindowFoot } from "@/shared/ui";
import { aiLinkApi } from "../api";
import type { AiKey } from "../types";
import { Connect } from "./connect";
import { KeyTimes } from "./key-times";
import { Scopes } from "./scopes";

/** One key: what it may do, how to use it in another place, and the way to end it. */
export function KeyWindow({ of, url, mine, owner, onClose, onGone }: { of: AiKey; url: string; mine: boolean; /** Whose it is, when it is someone else's. */ owner?: User; onClose: () => void; onGone: () => void }) {
  const { tr, lang, dateTime } = useFmt();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const name = owner && (lang === "en" && owner.name_en ? owner.name_en : owner.name);

  const revoke = async () => {
    setBusy(true);
    try {
      await aiLinkApi.revoke(of.id);
      toast(tr(`أُلغي المفتاح «${of.name}».`, `The key "${of.name}" was revoked.`), "success");
      onGone();
    } catch (e) {
      toast(errorText(e, tr), "danger");
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} title={<bdi>{of.name}</bdi>} className="max-w-xl">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <Scopes scopes={of.scopes} />
          <KeyTimes of={of} />
          <p className="text-[13px] text-muted">
            {name ? tr(`أنشأه ${name} في ${dateTime(of.created_at)}`, `Made by ${name} on ${dateTime(of.created_at)}`) : tr(`أُنشئ في ${dateTime(of.created_at)}`, `Made on ${dateTime(of.created_at)}`)}
          </p>
        </div>
        {mine && (
          <section className="flex flex-col gap-2 border-t border-line pt-4">
            <h3 className="text-sm font-semibold">{tr("اربطه بمساعد", "Connect an assistant")}</h3>
            <Connect url={url} />
          </section>
        )}
        {asking && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {tr("كل ما يستعمل هذا المفتاح يتوقف فوراً، ولا يعود.", "Everything that uses this key stops at once, and it can't come back.")}
          </p>
        )}
      </div>
      <WindowFoot>
        {asking ? (
          <>
            <Button disabled={busy} className="bg-danger text-card hover:bg-danger hover:opacity-90" onClick={revoke}>
              {tr("نعم، ألغِه", "Yes, revoke it")}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setAsking(false)}>
              {tr("تراجع", "Cancel")}
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={() => setAsking(true)}>
            {tr("ألغِ المفتاح", "Revoke the key")}
          </Button>
        )}
      </WindowFoot>
    </Dialog>
  );
}
