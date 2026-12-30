// The themes to choose from in the app. The ones that are only a dashboard have a frame of their own on the website
// (src/shared/shell/board-frame.tsx), which the app doesn't draw yet; nor the room of the mafia and the city of Baghdad, which are made of pictures.
import { isBoard, LOOKS, type LookInfo } from "@/shared/lib/look";

export const looksHere: readonly LookInfo[] = LOOKS.filter((l) => !isBoard(l.key) && l.key !== "mafia" && l.key !== "baghdad");
