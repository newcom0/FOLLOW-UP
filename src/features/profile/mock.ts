// The demo backend for profile pictures and a special member's badge and banner (section 21.1), with the rules the real server must keep (docs/backend.md, section 18). Only
// the demo build loads it. The demo keeps the picture inside the browser's storage as a "data:" link; the real server
// keeps the file in its file storage and answers its address.
import { audit } from "@/mock/audit";
import { commit, getDb } from "@/mock/db";
import { currentUser, fail, invalid, passwordMin, wait } from "@/mock/helpers";
import { DEMO_PASSWORD } from "@/mock/seed";
import { specialOf, withSpecial } from "@/mock/special";
import { canSeePhone, canSeeProject } from "@/shared/lib/access";
import { birthdayView } from "@/shared/lib/birthday";
import { BANNER_PICTURE, isBannerKey, SPECIAL_BADGES } from "@/shared/lib/special";
import { passwordProblem } from "@/shared/lib/password";
import { today } from "@/shared/lib/utils";
import { aboutProblems, keptAbout } from "./about";
import type { ProfileApi } from "./api";
import { canRemovePicture, nameProblems, PICTURE, pictureKind, uploadProblem } from "./rules";
import type { Profile } from "./types";

/** The bytes as base64 text, in pieces (a long picture would be too many arguments at once). */
function base64(bytes: Uint8Array) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

/** The stored person (not a copy), by id. */
const stored = (id: number) => getDb().users.find((u) => u.id === id);

/** The signed-in person, stored, when they are a special member (403 otherwise: the server decides, not the page). */
function member() {
  const me = currentUser();
  if (!specialOf(me)) fail(403, "FORBIDDEN", "الشارة والبانر للأعضاء المميّزين فقط.", "The badge and the banner are for special members only.");
  return stored(me.id)!;
}

/** Someone's profile, as the signed-in person may see it. */
function profileOf(id: number): Profile {
  const db = getDb();
  const viewer = currentUser();
  const user = stored(id);
  if (!user || user.deleted_at) return fail(404, "NOT_FOUND", "لم نجد هذا الشخص.", "This person was not found.");
  const about = db.about[id] ?? {};
  const team = db.teams.find((t) => t.id === user.team_id);
  const { phone, ...person } = withSpecial(birthdayView(viewer, user));
  return {
    ...about,
    person: { ...person, ...(phone && canSeePhone(viewer, user, about.show_phone) && { phone }) },
    ...(team && { team: { id: team.id, name: team.name, name_en: team.name_en, leads: team.lead_id === id } }),
    // Only what the viewer sees too: a profile never tells of a project they were not told about.
    projects: db.projects
      .filter((p) => (p.pm_id === id || p.member_ids.includes(id)) && canSeeProject(viewer, p))
      .map((p) => ({ id: p.id, name: p.name, name_en: p.name_en, leads: p.pm_id === id, done: p.state === "done" }))
      .sort((a, b) => Number(a.done) - Number(b.done)),
  };
}

export const profileMock: ProfileApi = {
  async profile(userId) {
    return wait(profileOf(userId));
  },

  async updateMyAbout(change) {
    const db = getDb();
    const me = stored(currentUser().id)!;
    for (const [field, p] of Object.entries(aboutProblems(change, today()))) invalid(field, p.ar, p.en);
    db.about[me.id] = keptAbout({ ...db.about[me.id], ...change });
    if (change.birth_date !== undefined && (change.birth_date || undefined) !== me.birth_date) {
      me.birth_date = change.birth_date || undefined;
      // The log says that it changed, never the date (section 20).
      audit(me.id, "user_changed", { type: "user", id: me.id, label: me.name }, [{ field: "birth_date" }]);
    }
    // One's own words about oneself: allowed in read-only mode, like the picture.
    commit({ own: true });
    return wait(profileOf(me.id));
  },

  async updateMyName(change) {
    const me = currentUser();
    const name = String(change?.name ?? "");
    const nameEn = String(change?.name_en ?? "");
    const problems = nameProblems(name, nameEn);
    for (const [field, p] of Object.entries(problems)) invalid(field, p.ar, p.en);
    const user = stored(me.id)!;
    const before = { name: user.name, name_en: user.name_en };
    user.name = name.trim();
    // An empty English name is kept as none: the site shows the Arabic one in English too.
    user.name_en = nameEn.trim() || undefined;
    const changes = (["name", "name_en"] as const).filter((k) => (before[k] ?? "") !== (user[k] ?? "")).map((k) => ({ field: k, from: before[k], to: user[k] }));
    if (changes.length) audit(user.id, "user_changed", { type: "user", id: user.id, label: user.name }, changes);
    commit();
    return wait(withSpecial(user));
  },

  async changeMyPassword(current, password) {
    const user = currentUser();
    const db = getDb();
    // The current one must be right (the demo keeps a password per account; others use the demo password).
    if (current !== (db.passwords?.[user.id] ?? DEMO_PASSWORD)) return invalid("current_password", "كلمة المرور الحالية غير صحيحة.", "The current password is wrong.");
    const problem = passwordProblem(password ?? "", passwordMin());
    if (problem) return invalid("password", problem.ar, problem.en);
    if (password === current) return invalid("password", "اختر كلمة مرور غير الحالية.", "Choose a password other than the current one.");
    (db.passwords ??= {})[user.id] = password;
    // The log says it changed, never the password.
    audit(user.id, "user_changed", { type: "user", id: user.id, label: user.name }, [{ field: "password" }]);
    commit();
    return wait(undefined);
  },

  async setMyPicture(picture) {
    const me = currentUser();
    const bytes = new Uint8Array(await picture.arrayBuffer());
    // The server checks again what the dialog checked: the real content (not the declared type) and the size.
    const problem = uploadProblem(bytes);
    if (problem === "empty") invalid("file", "الملف فارغ.", "The file is empty.");
    if (problem === "size")
      invalid("file", `الصورة أكبر من ${PICTURE.maxUploadBytes / 1024} ك.ب.`, `The picture is bigger than ${PICTURE.maxUploadBytes / 1024} KB.`);
    if (problem === "type") invalid("file", "هذا الملف ليس صورة JPEG أو PNG أو WebP.", "This file is not a JPEG, PNG or WebP picture.");
    const user = stored(me.id)!;
    user.avatar_url = `data:${pictureKind(bytes)};base64,${base64(bytes)}`;
    // A person's own picture is their own bookkeeping: read-only mode allows it (like their notification choices).
    commit({ own: true });
    return wait(withSpecial(user));
  },

  async removeMyPicture() {
    const me = currentUser();
    const user = stored(me.id)!;
    delete user.avatar_url;
    commit({ own: true });
    return wait(withSpecial(user));
  },

  async setMySpecial(change) {
    const user = member();
    if (change.badge !== undefined && !(SPECIAL_BADGES as readonly string[]).includes(change.badge)) invalid("badge", "اختر شارة من القائمة.", "Pick a badge from the list.");
    if (change.banner !== undefined && !isBannerKey(change.banner)) invalid("banner", "اختر تصميماً من القائمة.", "Pick a design from the list.");
    if (change.badge !== undefined) user.badge = change.badge;
    if (change.banner !== undefined) user.banner = change.banner;
    // Like the picture: a person's own look, allowed in read-only mode.
    commit({ own: true });
    return wait(withSpecial(user));
  },

  async setMyBanner(picture) {
    const user = member();
    const bytes = new Uint8Array(await picture.arrayBuffer());
    const problem = uploadProblem(bytes, BANNER_PICTURE.maxUploadBytes);
    if (problem === "empty") invalid("file", "الملف فارغ.", "The file is empty.");
    if (problem === "size")
      invalid("file", `الصورة أكبر من ${BANNER_PICTURE.maxUploadBytes / 1024} ك.ب.`, `The picture is bigger than ${BANNER_PICTURE.maxUploadBytes / 1024} KB.`);
    if (problem === "type") invalid("file", "هذا الملف ليس صورة JPEG أو PNG أو WebP.", "This file is not a JPEG, PNG or WebP picture.");
    user.banner = `data:${pictureKind(bytes)};base64,${base64(bytes)}`;
    commit({ own: true });
    return wait(withSpecial(user));
  },

  async removeMyBanner() {
    const user = member();
    delete user.banner;
    commit({ own: true });
    return wait(withSpecial(user));
  },

  async removePictureOf(userId) {
    const actor = currentUser();
    const user = stored(userId);
    if (!user) return fail(404, "NOT_FOUND", "لم يُعثر على المستخدم.", "User not found.");
    if (!canRemovePicture(actor, user)) return fail(403, "FORBIDDEN", "لا يمكنك إزالة صورة شخص آخر.", "You can't remove someone else's picture.");
    if (user.avatar_url) {
      delete user.avatar_url;
      // Removing someone else's picture is in the audit log (who did it, and to whom).
      if (user.id !== actor.id) audit(actor.id, "picture_removed", { type: "user", id: user.id, label: user.name });
      commit(user.id === actor.id ? { own: true } : undefined);
    }
    return wait(user);
  },
};
