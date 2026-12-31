import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { Choices } from "@/shared/ui";
import { commandFor, fileFor, HIDDEN } from "../rules";
import { CopyBox } from "./copy-box";

type Way = "app" | "command" | "file";

/** How an assistant is connected: the address and the key by themselves, one command, or the part of its settings file. */
export function Connect({ url, secret = HIDDEN, onCopied }: { url: string; secret?: string; /** Something with the key in it was copied. */ onCopied?: () => void }) {
  const { tr } = useFmt();
  const [way, setWay] = useState<Way>("app");
  return (
    <div className="flex flex-col gap-3">
      <Choices<Way>
        label={tr("طريقة الربط", "How to connect")}
        items={[
          { key: "app", label: tr("Claude وn8n", "Claude and n8n") },
          { key: "command", label: "Claude Code" },
          { key: "file", label: "Cursor" },
        ]}
        value={way}
        onChange={setWay}
      />
      {way === "command" && <CopyBox label={tr("أمر يُكتب في الطرفية", "A command for the terminal")} value={commandFor(url, secret)} onCopied={onCopied} />}
      {way === "file" && <CopyBox label={tr("يوضع في ملف mcp.json (Cursor وغيره)", "Goes into mcp.json (Cursor and others)")} value={fileFor(url, secret)} onCopied={onCopied} />}
      {way === "app" && (
        <>
          <p className="text-[13px] text-muted">
            {tr("في Claude: الإعدادات، ثم Connectors، ثم Add custom connector. ضع العنوان، واختر API key بصيغة Authorization: Bearer.", "In Claude: Settings, Connectors, Add custom connector. Put in the address, then choose API key, sent as Authorization: Bearer.")}
          </p>
          <CopyBox label={tr("عنوان الخادم", "Server address")} value={url} />
          <CopyBox label={tr("الترويسة (header)", "Header")} value={`Authorization: Bearer ${secret}`} onCopied={onCopied} />
        </>
      )}
      {secret === HIDDEN && <p className="text-[13px] text-muted">{tr("الموقع لا يحتفظ بمفتاحك: ضعه أنت مكان \u2066fup_…\u2069", "The site doesn't keep your key: put it where fup_… stands.")}</p>}
    </div>
  );
}
