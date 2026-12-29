// The website's window (a form, a list, a question) as a sheet from the bottom of the phone: the same props, the same
// order (title, lead, tabs, what is in it, its buttons at the foot with the main one first). It closes when it is pulled
// down, by its ✕, by a press beside it, and by the phone's Back. What was written in it is not thrown away without asking.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { propsOf } from "@/html/events";
import { useOnTop } from "@/shared/phone/address";
import { useFmt } from "@/shared/lib/i18n";
import { Text } from "@/shared/theme/text";
import { themeOf, type Theme } from "@/shared/theme/theme";
import { useLook } from "@/shared/lib/look";
import { DialogAnchorContext } from "./dialog-anchor";
import { Sheet } from "./sheet";
import { FootButton, WindowHead, WORDS } from "./window-bits";
import { useSlotFull, useWindowSlots, WindowSlot, WindowSlotsProvider } from "./window-parts";
import { BodyPlace, LeadPlace, PAD, SiteFoot, useWindowAs } from "./window-places";

/** How wide the website lets it be: only a tablet has more room than the window takes. */
const WIDE: Record<string, number> = { sm: 384, md: 448, lg: 512, xl: 576, "2xl": 672, "3xl": 768, "4xl": 896 };

const WRITING = new Set(["text", "url", "email", "tel", "number"]);

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  className,
  kept = false,
  unsaved = false,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  /** What is written in it is still there when it opens again: closing it asks nothing. */
  kept?: boolean;
  /** Something in it is not saved yet: closing it asks first. */
  unsaved?: boolean;
}) {
  const { tr } = useFmt();
  const theme = themeOf(useLook(), "window");
  const s = stylesOf(theme);
  const slots = useWindowSlots("dlg");
  const [asks, setAsks] = useState(false);
  // Under another page it is taken down, with what was typed in it: when it comes back there is nothing to ask about.
  const seen = useOnTop();
  if (asks && !(open && seen)) setAsks(false);

  /* ── What was written ── */
  // The lines somebody typed in, with their text then. (What the code put in one is not lost.)
  const lines = useRef(new Map<object, string>());
  const [holds, setHolds] = useState(false);
  const [was, setWas] = useState(open);
  if (was !== open) {
    setWas(open);
    if (open) setHolds(false);
  }
  if (holds && !seen) setHolds(false);
  useEffect(() => lines.current.clear(), [open, seen]);
  /** Is there text in one of them now? One that was emptied after it was sent has none. */
  const look = () => {
    const some = [...lines.current].some(([el, then]) => {
      if ((el as { isConnected?: boolean }).isConnected === false) return false;
      const now = propsOf(el)?.value;
      return !!(typeof now === "string" ? now : then).trim();
    });
    setHolds(some);
    return some;
  };
  // Every line of text says up through the window what was typed in it. A search, a password, a date are not writing.
  const typed = (e: { target: object; nativeEvent?: { text?: unknown } }) => {
    const text = e.nativeEvent?.text, type = propsOf(e.target)?.type;
    if (typeof text !== "string" || (typeof type === "string" && !WRITING.has(type))) return;
    lines.current.set(e.target, text);
    setHolds(!!text.trim());
  };

  const sheet = useRef<{ leave: () => void }>(null);
  /** Only its own button answers the question with yes: Back, a pull or a press beside the window go back to the writing. */
  const sure = useRef(false);
  useEffect(() => void (sure.current = false), [open]);
  const mayClose = () => {
    if (sure.current || kept || !(unsaved || look())) return true;
    setAsks(!asks);
    return false;
  };

  const hasLead = useSlotFull(slots, "lead"), hasTabs = useSlotFull(slots, "tabs"), hasFoot = useSlotFull(slots, "foot");
  const wide = Math.max(512, WIDE[/max-w-(\w+)/.exec(className ?? "")?.[1] ?? "lg"] ?? 512);
  const as = useWindowAs("dlg", Math.min(useWindowDimensions().width, wide), { className });
  return (
    <Sheet
      open={open}
      onClose={onClose}
      mayClose={mayClose}
      guard={!kept && (unsaved || holds)}
      handle={sheet}
      widest={wide}
      className={className}
      label={typeof title === "string" ? title : undefined}
      pad={hasTabs ? { ...PAD.dlg, top: 16 } : PAD.dlg}
      hasFoot={asks || !!footer || hasFoot}
      head={<WindowHead title={title} side={PAD.dlg.side} onClose={() => sheet.current?.leave()} />}
      top={
        <>
          {hasLead && (
            <LeadPlace as={as}>
              <WindowSlot slots={slots} place="lead" />
            </LeadPlace>
          )}
          <WindowSlot slots={slots} place="tabs" />
        </>
      }
      foot={
        asks ? (
          <View accessibilityLiveRegion="assertive" accessibilityRole="alert" style={s.asks}>
            <Text style={s.question}>{tr("لم يُحفظ ما كتبته. تتركه؟", "What you wrote is not saved. Leave it?")}</Text>
            <View style={s.answers}>
              <FootButton kind="main" onPress={() => setAsks(false)}>
                {tr("أكمل الكتابة", "Go on writing")}
              </FootButton>
              <FootButton
                onPress={() => {
                  sure.current = true;
                  sheet.current?.leave();
                }}
              >
                {tr("اتركه", "Leave it")}
              </FootButton>
            </View>
          </View>
        ) : (
          <>
            {footer && (
              <SiteFoot as={as} turned>
                {footer}
              </SiteFoot>
            )}
            {hasFoot && (
              <SiteFoot as={as}>
                <WindowSlot slots={slots} place="foot" />
              </SiteFoot>
            )}
          </>
        )
      }
    >
      <DialogAnchorContext value={null}>
        <WindowSlotsProvider value={slots}>
          <View {...({ onChange: typed } as object)}>
            <BodyPlace as={as} kind="dlg">
              {children}
            </BodyPlace>
          </View>
        </WindowSlotsProvider>
      </DialogAnchorContext>
    </Sheet>
  );
}

const made = new Map<Theme, ReturnType<typeof make>>();
/** The window's styles, for its own paper: its title stands outside what is in it. */
const stylesOf = (t: Theme) => {
  let s = made.get(t);
  if (!s) made.set(t, (s = make(t)));
  return s;
};
const make = ({ c }: Theme) =>
  StyleSheet.create({
    asks: { gap: 11, paddingHorizontal: PAD.dlg.side, paddingVertical: 14, borderTopWidth: 1, borderColor: c.line },
    question: { ...WORDS, fontWeight: "500", fontSize: 14.5, lineHeight: 22, color: c.text },
    answers: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  });
