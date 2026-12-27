// The platform's mark (Yasser, 27 December 2026: "change the icon and the browser icon and make it suit the new
// design"): three circles tied as on the map, and together a tick: work that moves on until it is done. White on a full circle. Here once, in the circle's own 24 × 24 grid; src/app/icon.svg (the browser's tab, and
// from it the app icons, scripts/make-icons.mjs) and public/offline.html hold the same shapes, since they are files of
// their own (tests/unit/mark.test.ts keeps them alike).

/** The two ties, each wider where it meets its circles. */
export const TIES =
  "M5.79 14.36Q6.65 14.59 7.3 15.36Q7.96 16.13 8.04 17.02L10.04 15.32Q9.18 15.09 8.53 14.32Q7.87 13.55 7.79 12.66ZM12.28 16.95Q13.05 15.18 14.66 13.16Q16.27 11.15 17.83 10.01L15.79 8.38Q15.02 10.15 13.41 12.17Q11.8 14.18 10.24 15.32Z";
/** The circles, from the first to the last. */
export const DOTS = [
  { x: 5.66, y: 12.18, r: 2.18 },
  { x: 10.17, y: 17.5, r: 2.18 },
  { x: 17.9, y: 7.83, r: 2.18 },
];
