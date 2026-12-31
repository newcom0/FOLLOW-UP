// The website's wheel for the colour of the glowing dashboard, for a finger. A twin with the same props: the wheel is one
// drawing (a phone's boxes have no gradient that goes round), the point follows the finger, and the whole app is painted
// anew when the finger lets go: that is too much to do for each step on the way.
import { Skia, SkiaPictureView, TileMode } from "@shopify/react-native-skia";
import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";
import { GREEN, hexOf, setGlowColour, useGlowColour, wheelColour, type Place } from "@/shared/lib/glow-colour";
import { useFmt } from "@/shared/lib/i18n";
import { useTheme } from "@/shared/theme/theme";
import { hueName, placeAt, spotOf } from "@web/shared/shell/glow-wheel";

const SIZE = 148, POINT = 30;
let drawn: ReturnType<typeof draw> | undefined;
function draw() {
  const recorder = Skia.PictureRecorder(), at = SIZE / 2, on = recorder.beginRecording(Skia.XYWHRect(0, 0, SIZE, SIZE));
  const paint = (shader: ReturnType<typeof Skia.Shader.MakeSweepGradient>) => {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    p.setShader(shader);
    return p;
  };
  const hues = ["#ff0000", "#ffff00", "#00ff00", "#00ffff", "#0000ff", "#ff00ff", "#ff0000"].map((c) => Skia.Color(c));
  on.save();
  on.rotate(-90, at, at); // red at the top
  on.drawCircle(at, at, at, paint(Skia.Shader.MakeSweepGradient(at, at, hues, null, TileMode.Clamp)));
  on.restore();
  on.drawCircle(at, at, at, paint(Skia.Shader.MakeRadialGradient({ x: at, y: at }, at, [Skia.Color("#ffffffff"), Skia.Color("#ffffff00")], null, TileMode.Clamp)));
  return recorder.finishRecordingAsPicture();
}

/** What a finger does in two directions, a screen reader does by the name of a step: how much further round, how much further out. */
const STEPS: Record<string, [round: number, out: number]> = { increment: [30, 0], decrement: [-30, 0], stronger: [0, 0.2], softer: [0, -0.2] };

export function GlowWheel({ onWear }: { onWear: () => void }) {
  const { tr } = useFmt(), { c } = useTheme(), chosen = useGlowColour();
  const [pulled, setPulled] = useState<Place | null>(null);
  const at = pulled ?? chosen ?? GREEN, spot = spotOf(at), name = hueName(at);
  const wear = (place: Place) => {
    setPulled(null);
    setGlowColour(place);
    onWear();
  };
  const move = (x: number, y: number, done: boolean) => {
    const to = placeAt((x / SIZE) * 2 - 1, (y / SIZE) * 2 - 1);
    if (done) wear(to);
    else setPulled(to);
  };
  const pull = Gesture.Pan()
    .minDistance(0)
    .onBegin((e) => {
      "worklet";
      scheduleOnRN(move, e.x, e.y, false);
    })
    .onUpdate((e) => {
      "worklet";
      scheduleOnRN(move, e.x, e.y, false);
    })
    .onFinalize((e) => {
      "worklet";
      scheduleOnRN(move, e.x, e.y, true);
    });
  return (
    <div className="glow-pick">
      <GestureDetector gesture={pull}>
        <View
          collapsable={false}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={tr("لون اللوحة المتوهّجة", "The colour of the glowing dashboard")}
          accessibilityValue={{ text: tr(`${name[0]}، القوة ${Math.round(at.strength * 100)}٪`, `${name[1]}, strength ${Math.round(at.strength * 100)}%`) }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }, { name: "stronger", label: tr("أقوى", "Stronger") }, { name: "softer", label: tr("أهدأ", "Softer") }]}
          onAccessibilityAction={(e) => {
            const [round, out] = STEPS[e.nativeEvent.actionName] ?? [0, 0];
            wear({ hue: (at.hue + round + 360) % 360, strength: Math.min(1, Math.max(0, at.strength + out)) });
          }}
          style={[styles.wheel, { outlineColor: c.lineStrong }]}
        >
          <SkiaPictureView picture={(drawn ??= draw())} pointerEvents="none" style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={[styles.point, { transform: [{ translateX: (spot.x / 100) * SIZE - POINT / 2 }, { translateY: (spot.y / 100) * SIZE - POINT / 2 }], backgroundColor: hexOf(wheelColour(at)) }]} />
        </View>
      </GestureDetector>
      <div className="glow-words">
        <b>{tr("لون اللوحة", "Its colour")}</b>
        <p>{tr("اختر أي لون من الدائرة، فتلبسه اللوحة كلها.", "Choose any colour on the wheel, and the whole dashboard wears it.")}</p>
        {chosen && (
          <button type="button" onClick={() => setGlowColour(null)} className="glow-back">
            <RotateCcw size={14} aria-hidden="true" />
            {tr("الأخضر كما كان", "Back to green")}
          </button>
        )}
      </div>
    </div>
  );
}

const styles = StyleSheet.create({
  // Left to right, also in Arabic: the point is placed from the left.
  wheel: { width: SIZE, height: SIZE, margin: 4, borderRadius: SIZE / 2, outlineWidth: 1, outlineOffset: 3, direction: "ltr" },
  point: { position: "absolute", left: 0, top: 0, width: POINT, height: POINT, borderWidth: 3, borderColor: "#ffffff", borderRadius: POINT / 2, boxShadow: "0 0 0 1.5px rgba(0,0,0,0.55), 0 2px 6px rgba(0,0,0,0.35)" },
});
