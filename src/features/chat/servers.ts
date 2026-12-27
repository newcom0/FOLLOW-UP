// Small helpers of the chat's servers that the pages share: the banner colours, a channel as a chat, and the server's
// picture made square in the browser before it is sent.
import type { Channel, Conversation, PresetServerBanner, Server, ServerBanner } from "./types";

/**
 * The banner colours a server can have (its card and settings), like Discord's choices: soft gradients from light at the
 * bottom to deep at the top. Fixed colours on purpose: they are the server's own, not the site's theme.
 */
export const BANNERS: { key: PresetServerBanner; ar: string; en: string; bg: string }[] = [
  { key: "night", ar: "ليلي", en: "Night", bg: "linear-gradient(180deg,#2b2a33 0%,#4a4954 60%,#6f6e78 100%)" },
  { key: "rose", ar: "وردي", en: "Rose", bg: "linear-gradient(180deg,#b0124f 0%,#e0457d 60%,#f6a3c0 100%)" },
  { key: "red", ar: "أحمر", en: "Red", bg: "linear-gradient(180deg,#b3121b 0%,#e2403d 60%,#f39a86 100%)" },
  { key: "orange", ar: "برتقالي", en: "Orange", bg: "linear-gradient(180deg,#b9520a 0%,#ea8a2c 60%,#f7c58a 100%)" },
  { key: "yellow", ar: "أصفر", en: "Yellow", bg: "linear-gradient(180deg,#b88a05 0%,#e3bd2c 60%,#f6e58f 100%)" },
  { key: "violet", ar: "بنفسجي", en: "Violet", bg: "linear-gradient(180deg,#4f1f78 0%,#8a49b3 60%,#cfa5e6 100%)" },
  { key: "sky", ar: "سماوي", en: "Sky", bg: "linear-gradient(180deg,#0a68b3 0%,#2fa3ea 60%,#9fd8f8 100%)" },
  { key: "mint", ar: "نعناعي", en: "Mint", bg: "linear-gradient(180deg,#0f8c78 0%,#3fc9ae 60%,#b2f0e2 100%)" },
  { key: "olive", ar: "زيتوني", en: "Olive", bg: "linear-gradient(180deg,#2f4a12 0%,#5d7f2a 60%,#a9c27a 100%)" },
];

const HEX = /^#[0-9a-f]{6}$/i;

/** Whether a value is a server colour the server accepts: a ready one's name, or any colour as "#rrggbb". */
export const isServerBanner = (b: unknown): b is ServerBanner => typeof b === "string" && (HEX.test(b) || BANNERS.some((x) => x.key === b));

/** Whether the server's colour is one picked from the wheel (not a ready one). */
export const isCustomBanner = (b: ServerBanner) => HEX.test(b);

/** What to paint for a server's colour: a ready one's gradient, the picked colour itself, or the first one for anything else. */
export const bannerBg = (key: ServerBanner) => (HEX.test(key) ? key.toLowerCase() : (BANNERS.find((b) => b.key === key) ?? BANNERS[0]).bg);

/**
 * The colour of the initials on the server's colour: white on the ready ones (all deep at the top) and on dark picked
 * colours, near-black on light ones (a white server, #FFFFFF, would hide white letters). By the colour's brightness.
 */
export function bannerInk(key: ServerBanner): string {
  if (!HEX.test(key)) return "#ffffff";
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(key.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? "#111214" : "#ffffff";
}

/** A channel as one of the chats, so the message list, the mute button and the details window work for it unchanged. */
export function channelChat(server: Server, channel: Channel): Conversation {
  const everyone = channel.private ? server.member_ids.filter((id) => id === server.owner_id || channel.member_ids.includes(id)) : server.member_ids;
  return { key: channel.key, kind: "channel", title: channel.name, member_ids: everyone, created_by: server.owner_id, unread: channel.unread, pins: channel.pins, can: channel.can };
}

/** The server's picture: the middle square of the picked image, 256 px, as WebP (JPEG where WebP can't be made). */
export async function squareIcon(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
  bitmap.close();
  const make = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.9));
  const webp = await make("image/webp");
  if (webp && webp.type === "image/webp") return webp;
  return (await make("image/jpeg"))!;
}

/**
 * A server emoji's picture, ready to upload: the whole picture made to fit 128×128 (not cut, like Discord), with its
 * transparency kept, as WebP (PNG where the browser can't make WebP). A GIF is sent as it is so that it still moves.
 */
export async function emojiPicture(file: File): Promise<Blob> {
  if (file.type === "image/gif") return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 128 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const make = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.92));
  const webp = await make("image/webp");
  if (webp && webp.type === "image/webp") return webp;
  return (await make("image/png"))!;
}
