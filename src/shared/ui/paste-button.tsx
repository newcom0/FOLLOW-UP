import { ClipboardPaste } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { canReadClipboard, readClipboardPictures } from "@/shared/lib/paste-files";
import { cn } from "@/shared/lib/utils";
import { Button } from "./button";
import { useToast } from "./use-toast";

const never = () => () => {};

/**
 * "Paste" for phones and tablets (17 December 2026): a finger has no Ctrl+V outside a text box, so this button reads
 * the picture that was copied. Only on touch screens, and only where the browser can read the clipboard; with a mouse
 * Ctrl+V does the same (see `usePasteFiles`).
 */
export function PasteButton({ onFiles, disabled, className }: { onFiles: (files: File[]) => void; disabled?: boolean; className?: string }) {
  const { tr } = useFmt();
  const toast = useToast();
  const can = useSyncExternalStore(never, canReadClipboard, () => false);
  if (!can) return null;
  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={disabled}
      className={cn("hidden pointer-coarse:inline-flex", className)}
      onClick={async () => {
        try {
          const files = await readClipboardPictures();
          if (files.length) onFiles(files);
          else toast(tr("لا توجد صورة منسوخة. انسخ صورة أولاً.", "There's no copied picture. Copy one first."));
        } catch {
          toast(tr("لم يسمح المتصفح بقراءة ما نسخته.", "The browser didn't allow reading what you copied."));
        }
      }}
    >
      <ClipboardPaste size={15} aria-hidden="true" />
      {tr("الصق", "Paste")}
    </Button>
  );
}
