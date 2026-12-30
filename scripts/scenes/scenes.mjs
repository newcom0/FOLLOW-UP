// Where the eye stands in each scene (`wide` for a screen, `tall` for a phone), its lights (trace.mjs), and the pictures
// made of them (mix.mjs).
// lens: how wide the lens is open, and the distance at which it is sharp.
// few: a number that has no noise needs few looks. even: kept as it is, not as an eye sees it.
// files: a picture of one light in its colours, or of up to three things in grey, one in each colour: [layer, which of its colours, how bright it is kept].
export const SCENES = {
  mafia: {
    views: {
      wide: { eye: [0, 0.62, -1.62], aim: [0, 0.4, 0.6], zoom: 2.9, lens: [0.006, 1.72] },
      tall: { eye: [0.5, 0.68, -1.75], aim: [0.5, 0.5, 0.6], zoom: 2.05, lens: [0.006, 1.9] },
    },
    layers: { lamp: { id: 0 }, street: { id: 1 }, sign: { id: 2 }, ember: { id: 3 }, colors: { id: 8, few: 24 }, air: { id: 9, few: 96 } },
    files: {
      lamp: { light: "lamp", much: 1 },
      street: { light: "street", much: 1 },
      rest: { parts: [["sign", 0, 1], ["ember", 0, 1], ["air", 1, 1]] },
      air: { parts: [["air", 0, 1], null, ["air", 2, 1]], even: true },
    },
  },
};
