// The pieces on the phone: the website's own files, packed into the app, each cut to one round the first time it plays
// (./round.ts) and kept.
import { Directory, File, Paths } from "expo-file-system";
import { AssetRegistry } from "react-native";
import { assetFile } from "@/shared/phone/files";
import { LAP, type Piece } from "./pieces";
import { oneRound } from "./round";

const FILES: Record<string, number> = {
  babylon: require("../../../../public/music/babylon.m4a"),
  "babylon-procession": require("../../../../public/music/babylon-procession.m4a"),
  christmas: require("../../../../public/music/christmas.m4a"),
  "christmas-sleigh": require("../../../../public/music/christmas-sleigh.m4a"),
  halloween: require("../../../../public/music/halloween.m4a"),
  "halloween-bones": require("../../../../public/music/halloween-bones.m4a"),
  cyberpunk: require("../../../../public/music/cyberpunk.m4a"),
  "cyberpunk-rain": require("../../../../public/music/cyberpunk-rain.m4a"),
  iraq: require("../../../../public/music/iraq.m4a"),
  "iraq-jurjina": require("../../../../public/music/iraq-jurjina.m4a"),
  mafia: require("../../../../public/music/mafia.m4a"),
  "mafia-siciliana": require("../../../../public/music/mafia-siciliana.m4a"),
  baghdad: require("../../../../public/music/baghdad.m4a"),
  "baghdad-mutanabbi": require("../../../../public/music/baghdad-mutanabbi.m4a"),
  "galaxy-tide": require("../../../../public/music/galaxy-tide.m4a"),
  galaxy: require("../../../../public/music/galaxy.m4a"),
  "galaxy-drift": require("../../../../public/music/galaxy-drift.m4a"),
};

const folder = new Directory(Paths.cache, "music");

/** Where one round of the piece lies on the phone. */
export async function roundOf({ id, secs }: Piece): Promise<string> {
  const packed = FILES[id], mark = AssetRegistry.getAssetByID(packed)?.hash ?? "0";
  // Its mark is in its name, so a piece that a new version of the app brings is cut again.
  const name = `${id}.${mark}.m4a`, made = new File(folder, name);
  if (made.exists) return made.uri;
  const { uri } = await assetFile(packed);
  const whole = new File(uri);
  let round: Uint8Array;
  try {
    round = oneRound(await whole.bytes(), LAP, secs);
  } catch {
    return uri; // Not as expected: the whole file plays, with a small seam between two rounds.
  }
  folder.create({ intermediates: true, idempotent: true });
  for (const old of folder.list()) if (old instanceof File && old.name.startsWith(`${id}.`)) old.delete();
  // Under another name until it is all there: an app that is closed halfway must not leave half a piece.
  const half = new File(folder, `${id}.half`);
  half.create({ overwrite: true });
  await half.write(round);
  half.rename(name);
  whole.delete();
  return made.uri;
}
