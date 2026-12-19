"use client";
import { Check, Copy, X } from "lucide-react";
import { useState } from "react";
import { copyImage } from "@/shared/lib/clipboard";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";

/**
 * A small button that copies a picture, ready to paste with Ctrl+V in the chat, a comment or another app (Yasser, 19
 * December 2026, a standing rule: "everywhere that contains pics, make it able to copy and paste"). It says "copied"
 * (or that it failed) for two seconds. `name` is what the picture is, for screen readers ("the picture of Sara").
 */
export function CopyPictureButton({ url, name, className }: { url: string; name?: string; className?: string }) {
  const { tr } = useFmt();
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  const copy = async (e: React.MouseEvent) => {
    // It often sits on a link or a card that opens something: the copy is all a press here does.
    e.preventDefault();
    e.stopPropagation();
    try {
      await copyImage(url);
      setState("ok");
    } catch {
      setState("fail");
    }
    setTimeout(() => setState("idle"), 2000);
  };
  const label =
    state === "ok" ? tr("نُسخت الصورة", "Picture copied") : state === "fail" ? tr("تعذّر نسخ الصورة", "Couldn't copy the picture") : name ? tr(`انسخ ${name}`, `Copy ${name}`) : tr("انسخ الصورة", "Copy the picture");
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={label}
      title={label}
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-card/90 text-muted shadow-sm backdrop-blur-sm transition-colors hover:bg-card hover:text-text",
        state === "ok" && "text-(--st-done-ink)",
        state === "fail" && "text-danger",
        className,
      )}
    >
      {state === "ok" ? <Check size={14} aria-hidden="true" /> : state === "fail" ? <X size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      <span role="status" className="sr-only">
        {state === "idle" ? "" : label}
      </span>
    </button>
  );
}

/** Ctrl+C (⌘C) on a focused picture copies it, like a picture in the chat. Put it on the picture's button or link. */
export function copyOnKey(url: string) {
  return (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
      e.preventDefault();
      copyImage(url).catch(() => {});
    }
  };
}
