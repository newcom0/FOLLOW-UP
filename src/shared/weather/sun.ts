// Where the sun and the moon stand over Baghdad at a moment, counted here from the time alone (the short formulas of the
// Astronomical Almanac: the sun to a hundredth of a degree, the moon to about half of one, far finer than the eye sees).
// Numbers only: tests/unit/baghdad-sky.test.ts.

const RAD = Math.PI / 180;
/** Baghdad, by the river. */
export const PLACE = { lat: 33.31, lon: 44.39 };

export interface Stand {
  /** From the north through the east, 0 to 360. */
  way: number;
  /** Over the horizon, in degrees; below it less than 0. */
  high: number;
}

/** Days since noon of 1 January 2000 in Greenwich. */
const days = (at: number) => at / 86_400_000 - 10_957.5;
const turn = (deg: number) => ((deg % 360) + 360) % 360;

/** From the place on the sky (along the sun's yearly way, and off it) to where it stands here. */
function stand(n: number, long: number, off: number): Stand {
  const tilt = (23.439 - 0.0000004 * n) * RAD, l = long * RAD, b = off * RAD;
  const x = Math.cos(b) * Math.cos(l), y = Math.cos(tilt) * Math.cos(b) * Math.sin(l) - Math.sin(tilt) * Math.sin(b), z = Math.sin(tilt) * Math.cos(b) * Math.sin(l) + Math.cos(tilt) * Math.sin(b);
  const right = Math.atan2(y, x), up = Math.asin(z);
  const here = turn((18.697374558 + 24.06570982441908 * n) * 15 + PLACE.lon) * RAD - right, lat = PLACE.lat * RAD;
  const high = Math.asin(Math.sin(lat) * Math.sin(up) + Math.cos(lat) * Math.cos(up) * Math.cos(here));
  const way = Math.atan2(-Math.sin(here) * Math.cos(up), Math.cos(lat) * Math.sin(up) - Math.sin(lat) * Math.cos(up) * Math.cos(here));
  return { way: turn(way / RAD), high: high / RAD };
}
const sunLong = (n: number) => {
  const g = (357.528 + 0.9856003 * n) * RAD;
  return 280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g);
};
export const sunAt = (at: number): Stand => stand(days(at), sunLong(days(at)), 0);

export interface Moon extends Stand {
  /** How much of it is lit, 0 to 1. */
  lit: number;
  /** It grows: lit from the west. */
  grows: boolean;
}
export function moonAt(at: number): Moon {
  const n = days(at), m = (134.963 + 13.064993 * n) * RAD, f = (93.272 + 13.22935 * n) * RAD, d = (297.85 + 12.190749 * n) * RAD;
  const long = 218.316 + 13.176396 * n + 6.289 * Math.sin(m) + 1.274 * Math.sin(2 * d - m) + 0.658 * Math.sin(2 * d);
  const apart = turn(long - sunLong(n));
  return { ...stand(n, long, 5.128 * Math.sin(f)), lit: (1 - Math.cos(apart * RAD)) / 2, grows: apart < 180 };
}
