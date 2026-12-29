// What a circle of the website holds (an icon, a number, a person's picture), over a planet: drawn from what the website
// says is in it, in the sizes that this theme gives it (app/world-galaxy.css).
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { Image, StyleSheet, View } from "react-native";
import { pictureOf } from "@/html";
import { blur } from "@/shared/theme/blur";
import { Text } from "@/shared/theme/text";
import { themeOf } from "@/shared/theme/theme";
import { FONT, styled } from "@/shared/theme/tw";

interface Within {
  className?: string;
  children?: ReactNode;
  src?: string;
}
const DARK = "rgba(4,5,15,0.9)";
const wordsIn = (n: ReactNode): string => (typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(wordsIn).join("") : isValidElement(n) ? wordsIn((n.props as Within).children) : "");
const within = (n: ReactNode): ReactElement<Within>[] => (Array.isArray(n) ? n.flatMap(within) : isValidElement(n) ? [n as ReactElement<Within>] : []);

/** `icon`: the size of an icon; `text`: of a number; `person`: how wide a picture is, and the line round it. */
export function Face({ face, icon, text, person, edge }: { face: ReactNode; icon: number; text: number; person: number; edge: number }): ReactNode {
  if (face === undefined || face === null || typeof face === "boolean" || face === "") return null;
  if (typeof face === "string" || typeof face === "number") return <Text style={[s.number, { fontSize: text, lineHeight: Math.round(text * 1.4) }]}>{face}</Text>;
  if (!isValidElement(face)) return null;
  const el = face as ReactElement<Within>, { className = "", children, src } = el.props;
  if (className.includes("nd-person") || src !== undefined) {
    // A person: their picture, or the first letter of their name on their colour.
    const picture = src ?? within(children).find((c) => c.props.src)?.props.src, round = { width: person, height: person, borderRadius: person / 2 };
    const { style } = styled(className.split(/\s+/).filter((w) => /^(bg|text)-/.test(w)).join(" "), themeOf("galaxy", "page"));
    return (
      <View style={[s.person, round, { backgroundColor: style.backgroundColor, boxShadow: `0 0 0 ${edge}px rgba(255,255,255,${edge > 1 ? 0.75 : 0.6})` }]}>
        {picture ? <Image source={pictureOf(picture) ?? undefined} style={round} fadeDuration={0} /> : <Text style={[s.number, { color: style.color, fontWeight: "400", textShadowRadius: 0, fontSize: person * 0.36, lineHeight: person * 0.6 }]}>{wordsIn(children)}</Text>}
      </View>
    );
  }
  // A word in a plain box, or an icon: the only thing here that has no words in it.
  const words = wordsIn(children);
  if (words) return <Face face={words} icon={icon} text={text} person={person} edge={edge} />;
  return cloneElement(el as ReactElement<{ size?: number; color?: string; strokeWidth?: number }>, { size: icon, color: "#ffffff", strokeWidth: edge > 1 ? 2 : 1.6 });
}

const s = StyleSheet.create({
  number: { fontFamily: FONT, fontWeight: "600", color: "#ffffff", fontVariant: ["tabular-nums"], textShadowColor: DARK, textShadowRadius: blur(8), includeFontPadding: false },
  person: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
});
