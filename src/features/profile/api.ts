// Everyone's profile (section 32), and the person's own: their picture, and a special member's badge and banner (section 21.1). Pages call `profileApi`; the .env switch decides if it is the real server
// (`profileHttp`) or the demo backend (./mock.ts). Both follow `ProfileApi`. docs/backend.md section 18.
import { http, lazyApi } from "@/shared/api";
import type { User } from "@/shared/api/types";
import type { AboutChange, Profile } from "./types";

export interface ProfileApi {
  /** Anyone's profile, for everyone who signs in: `GET /users/{id}/profile`. 404 when there is no such person. */
  profile(userId: number): Promise<Profile>;
  /** What I write about myself: `PATCH /me/profile`. Answers my profile; 422 with the field that is wrong. */
  updateMyAbout(change: AboutChange): Promise<Profile>;
  /** Sets or replaces my picture: the small square the browser made (WebP or JPEG). Answers me, with `avatar_url`. */
  setMyPicture(picture: Blob): Promise<User>;
  /** Removes my picture: my initial shows again. Answers me. */
  removeMyPicture(): Promise<User>;
  /** Removes someone's picture (the CEO and the admin, for a picture that is not appropriate). Answers that person. */
  removePictureOf(userId: number): Promise<User>;
  /**
   * Changes my own name (the CEO, 15 December 2026, TSK-1061 "how can I update my name?"): `PATCH /me {name, name_en}`.
   * Answers me. 422 on `name` (empty or over 120) or `name_en` (over 120). The job, team and email stay with the admin.
   */
  updateMyName(change: { name: string; name_en: string }): Promise<User>;
  /** Changes my own password: `PUT /me/password {current_password, password}` (422 on a wrong current one). */
  changeMyPassword(current: string, password: string): Promise<void>;
  /**
   * A special member's badge and banner design: `PATCH /me/special {badge?, banner?}` (a badge of SPECIAL_BADGES, a
   * banner design key of SPECIAL_BANNERS). 403 for someone who is not a member, 422 for an unknown badge or design.
   */
  setMySpecial(change: { badge?: string; banner?: string }): Promise<User>;
  /** A special member's own banner picture (the 960×320 copy the browser made): `PUT /me/banner`. Answers me. */
  setMyBanner(picture: Blob): Promise<User>;
  /** Back to the first design: `DELETE /me/banner`. Answers me. */
  removeMyBanner(): Promise<User>;
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const profileHttp: ProfileApi = {
  profile: (userId) => data(http.get<Profile>(`/users/${userId}/profile`)),
  updateMyAbout: (change) => data(http.patch<Profile>("/me/profile", change)),
  setMyPicture: (picture) => {
    // A file goes as "multipart/form-data" with one field, `file` (like the attachments).
    const form = new FormData();
    form.append("file", picture, picture.type === "image/webp" ? "avatar.webp" : "avatar.jpg");
    return data(http.put<User>("/me/avatar", form));
  },
  removeMyPicture: () => data(http.delete<User>("/me/avatar")),
  removePictureOf: (userId) => data(http.delete<User>(`/users/${userId}/avatar`)),
  updateMyName: (change) => data(http.patch<User>("/me", change)),
  changeMyPassword: (current, password) => data(http.put<void>("/me/password", { current_password: current, password })),
  setMySpecial: (change) => data(http.patch<User>("/me/special", change)),
  setMyBanner: (picture) => {
    const form = new FormData();
    form.append("file", picture, picture.type === "image/webp" ? "banner.webp" : "banner.jpg");
    return data(http.put<User>("/me/banner", form));
  },
  removeMyBanner: () => data(http.delete<User>("/me/banner")),
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const profileApi: ProfileApi =
  process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => m.profileMock)) : profileHttp;
