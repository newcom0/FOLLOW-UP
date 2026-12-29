// The phone's clipboard as the browser's `navigator.clipboard`, with pictures: copied out as PNG and pasted in from any app.
import * as Clipboard from "expo-clipboard";
import { base64Of, bytesOf, PhoneBlob } from "./files";

/** `ClipboardItem`: the same thing in one or more kinds; each may still be on its way. */
export class PictureItem {
  readonly types: string[];
  readonly presentationStyle = "unspecified";
  constructor(private kinds: Record<string, string | Blob | Promise<string | Blob>>) {
    this.types = Object.keys(kinds);
    if (!this.types.length) throw new TypeError("Failed to construct 'ClipboardItem': Empty dictionary argument");
  }
  async getType(type: string): Promise<Blob> {
    if (!(type in this.kinds)) throw new DOMException(`Failed to execute 'getType' on 'ClipboardItem': The type was not found`, "NotFoundError");
    const it = await this.kinds[type];
    return typeof it === "string" ? new PhoneBlob([it], { type }) : it;
  }
  static supports = (type: string) => type === "image/png" || type === "text/plain";
}

const noPicture = () => new DOMException("The clipboard can't take this.", "NotAllowedError");
export const clipboard = {
  /** Whether a picture was copied (./pick-files.ts offers it). Its kind only is asked: the phone tells the person when an app reads what is in it. */
  hasPicture: () => Clipboard.hasImageAsync(),
  writeText: async (text: string) => void (await Clipboard.setStringAsync(String(text))),
  readText: () => Clipboard.getStringAsync(),
  async write(items: PictureItem[]) {
    const item = items[0];
    if (item?.types.includes("image/png")) return Clipboard.setImageAsync(base64Of(new Uint8Array(await (await item.getType("image/png")).arrayBuffer())));
    if (item?.types.includes("text/plain")) return void (await Clipboard.setStringAsync(await (await item.getType("text/plain")).text()));
    throw noPicture();
  },
  /** A picture first; else the text. */
  async read() {
    const picture = await picturePng();
    if (picture) return [new PictureItem({ "image/png": picture })];
    const text = await Clipboard.getStringAsync();
    return text ? [new PictureItem({ "text/plain": text })] : [];
  },
};

async function picturePng(): Promise<Blob | null> {
  if (!(await clipboard.hasPicture())) return null;
  const it = await Clipboard.getImageAsync({ format: "png" });
  return it && new PhoneBlob([bytesOf(it.data.slice(it.data.indexOf(",") + 1))], { type: "image/png" });
}
