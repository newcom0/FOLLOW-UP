// Where the eye stands in each scene (`wide` for a screen, `tall` for a phone), its lights (trace.mjs), and the pictures
// made of them (mix.mjs).
// lens: how wide the lens is open, and the distance at which it is sharp.
// few: a number that has no noise needs few looks. even: kept as it is, not as an eye sees it.
// fine: how much of it the file keeps (0 to 1).
// files: a picture of one light in its colours, or of up to three things in grey, one in each colour: [layer, which of its colours, how bright it is kept].
export const SCENES = {
  baghdad: {
    views: {
      wide: { eye: [0, 16, 0], aim: [0, 17.7, 10], zoom: 2, lens: [0, 100] },
      tall: { eye: [3.4, 16, 0], aim: [3.7, 18, 10], zoom: 1.7, lens: [0, 100] },
    },
    layers: { colors: { id: 8, few: 64 }, shape: { id: 9, few: 64 }, place: { id: 10, few: 64 }, shade: { id: 11, few: 192 }, sun1: { id: 12, few: 96 }, sun2: { id: 13, few: 96 }, sun3: { id: 14, few: 96 }, sun4: { id: 15, few: 96 } },
    files: {
      colors: { light: "colors" },
      shape: { light: "shape", even: true },
      place: { light: "place", even: true },
      shade: { light: "shade", even: true },
      sun1: { light: "sun1", even: true, fine: 0.86 },
      sun2: { light: "sun2", even: true, fine: 0.86 },
      sun3: { light: "sun3", even: true, fine: 0.86 },
      sun4: { light: "sun4", even: true, fine: 0.86 },
    },
  },
};
