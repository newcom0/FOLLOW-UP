/** Someone who wants to hear when a circle is touched (the sound of a press): its path, its place among the others, and whether it goes back. */
type Heard = (path: string, index: number, back: boolean) => void;
const heard = new Set<Heard>();
export function onCircleTouch(listener: Heard): () => void {
  heard.add(listener);
  return () => void heard.delete(listener);
}
/** Said by whichever map is on the screen. */
export const circleTouched: Heard = (path, index, back) => heard.forEach((l) => l(path, index, back));
