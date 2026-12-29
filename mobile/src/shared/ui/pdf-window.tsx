// A PDF that opens from the site. One the site made shows its pages here, with "Print" and "Download", as on the website.
// One that somebody uploaded opens in the phone's own app for PDF files (it zooms, searches and prints), and the
// website's window is only there while it comes, or to say that it couldn't.
import { FileText } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Image, StyleSheet, useWindowDimensions, View } from "react-native";
import { PdfWindow as WebWindow, type PdfDocument } from "@web/shared/ui/pdf-window";
import { useFmt } from "@/shared/lib/i18n";
import { saveFile } from "@/shared/lib/save-file";
import { uriOf } from "@/shared/phone/files";
import { openOrSave } from "@/shared/phone/save";
import { Text } from "@/shared/theme/text";
import { useStyles, useTheme, type Theme } from "@/shared/theme/theme";
import { Sheet } from "./sheet";
import { FootButton, WindowHead, WORDS } from "./window-bits";
import { FootPlace, PAD } from "./window-places";

export type { PdfDocument };
type Props = Parameters<typeof WebWindow>[0];

export function PdfWindow(p: Props) {
  const [made, setMade] = useState<Required<PdfDocument> | null>(null);
  const load = async (signal: AbortSignal): Promise<PdfDocument> => {
    const doc = await p.load(signal);
    if (!signal.aborted) {
      if (doc.pages) setMade({ file: doc.file, pages: doc.pages });
      else {
        await openOrSave(doc.file, p.fileName);
        p.onClose();
      }
    }
    // Nothing more for the website's window to show: it says "opening" until it is gone.
    return new Promise(() => {});
  };
  return made ? <Pages {...p} {...made} /> : <WebWindow {...p} load={load} />;
}

/** The pages one under the other. Only the ones near the screen are in the memory: a long list has a hundred. */
function Pages({ title, fileName, file, pages, onPrint, onClose }: Props & Required<PdfDocument>) {
  const { tr } = useFmt();
  const { c } = useTheme();
  const s = useStyles(make);
  const sheet = useRef<{ leave: () => void }>(null);
  const wide = Math.min(useWindowDimensions().width, 760) - 2 * SIDE;
  const [shape, setShape] = useState(1785 / 2526);
  const [uris, setUris] = useState<string[]>([]);
  useEffect(() => {
    let on = true;
    void Promise.all(pages.map((b) => uriOf(b))).then((all) => {
      if (!on) return;
      setUris(all);
      Image.getSize(all[0], (w, h) => on && setShape(h / w), () => {});
    });
    return () => void (on = false);
  }, [pages]);
  const high = Math.round(wide * shape) + GAP;
  return (
    <Sheet<string>
      open
      own
      onClose={onClose}
      handle={sheet}
      widest={760}
      tall
      label={title}
      pad={{ side: SIDE, top: 4, bottom: 16 }}
      hasFoot
      head={
        <WindowHead
          title={
            <View style={s.title}>
              <FileText size={18} color={c.accentInk} />
              <Text accessibilityRole="header" numberOfLines={1} style={s.titleWords}>
                {title}
              </Text>
            </View>
          }
          side={PAD.dlg.side}
          onClose={() => sheet.current?.leave()}
        />
      }
      foot={
        <FootPlace of="dlg">
          <FootButton kind="main" onPress={() => saveFile(fileName, file)}>
            {tr("نزّل", "Download")}
          </FootButton>
          {onPrint && <FootButton onPress={onPrint}>{tr("اطبع", "Print")}</FootButton>}
          <FootButton onPress={() => void openOrSave(file, fileName)}>{tr("افتحه", "Open")}</FootButton>
        </FootPlace>
      }
      list={{
        data: uris,
        keyOf: (u) => u,
        high: (i) => ({ length: high, offset: high * i }),
        row: ({ item, index }) => (
          <View style={{ height: high }}>
            {/* Read no bigger than it is shown: a page is 18 MB as it is. */}
            <Image
              source={{ uri: item }}
              resizeMethod="resize"
              fadeDuration={0}
              accessibilityLabel={tr(`الصفحة ${index + 1} من ${uris.length}`, `Page ${index + 1} of ${uris.length}`)}
              style={[s.page, { height: high - GAP }]}
            />
          </View>
        ),
      }}
    >
      {null}
    </Sheet>
  );
}

const SIDE = 14, GAP = 12;
const make = ({ c }: Theme) =>
  StyleSheet.create({
    title: { flexDirection: "row", alignItems: "center", gap: 8 },
    titleWords: { ...WORDS, flex: 1, fontWeight: "600", fontSize: 18, lineHeight: 27, color: c.text },
    page: { width: "100%", backgroundColor: "#ffffff", borderWidth: 1, borderColor: c.line },
  });
