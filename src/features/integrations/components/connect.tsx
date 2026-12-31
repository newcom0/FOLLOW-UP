import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { Choices } from "@/shared/ui";
import { commandFor, fileFor, HIDDEN } from "../rules";
import { CopyBox } from "./copy-box";

type Way = "command" | "file" | "address";

/** How an assistant is connected: one command, the part of its settings file, or the address by itself. */
export function Connect({ url, secret = HIDDEN, onCopied }: { url: string; secret?: string; /** Something with the key in it was copied. */ onCopied?: () => void }) {
  const { tr } = useFmt();
  const [way, setWay] = useState<Way>("command");
  return (
    <div className="flex flex-col gap-3">
      <Choices<Way>
        label={tr("طريقة الربط", "How to connect")}
        items={[
          { key: "command", label: "Claude Code" },
          { key: "file", label: tr("Cursor وغيره", "Cursor and others") },
          { key: "address", label: tr("العنوان فقط", "Address only") },
        ]}
        value={way}
        onChange={setWay}
      />
      {way === "command" && <CopyBox label={tr("أمر يُكتب في الطرفية", "A command for the terminal")} value={commandFor(url, secret)} onCopied={onCopied} />}
      {way === "file" && <CopyBox label={tr("يوضع في ملف mcp.json", "Goes into mcp.json")} value={fileFor(url, secret)} onCopied={onCopied} />}
      {way === "address" && (
        <>
          <CopyBox label={tr("عنوان الخادم", "Server address")} value={url} />
          <CopyBox label={tr("الترويسة (header)", "Header")} value={`Authorization: Bearer ${secret}`} onCopied={onCopied} />
        </>
      )}
      {secret === HIDDEN && <p className="text-[13px] text-muted">{tr("ضع مفتاحك مكان fup_… : الموقع لا يحتفظ به.", "Put your key where fup_… stands: the site doesn't keep it.")}</p>}
    </div>
  );
}
