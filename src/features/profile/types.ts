// The data shapes of the profile. The person is the shared `User` (src/shared/api/types.ts, with `avatar_url`).
import type { User } from "@/shared/api/types";

/** Where my own profile window opens: the profile itself, on what I write about myself, or straight on choosing a picture. */
export type ProfileStart = "view" | "about" | "pick";

/** A picture the person picked, read by the browser, waiting to be cropped. */
export interface PickedPicture {
  /** A short-lived address of the file in this tab (URL.createObjectURL), freed when it is done. */
  url: string;
  w: number;
  h: number;
  image: HTMLImageElement;
}

/** What a person wrote about themself. Everything may be missing: nobody has to write anything. */
export interface AboutMe {
  bio?: string;
  city?: string;
  skills?: string[];
  /** Full addresses, http or https only. */
  links?: string[];
  /** Colleagues see my phone number. Without it only I, the admin and the CEO do. */
  show_phone?: boolean;
}

/** What the form sends (`PATCH /me/profile`): only what is there changes; an empty one is taken away. */
export interface AboutChange extends AboutMe {
  /** "YYYY-MM-DD", or null for none. */
  birth_date?: string | null;
}

/** Someone's profile, as this viewer may see it (`GET /users/{id}/profile`). */
export interface Profile extends AboutMe {
  /** As in GET /users: colleagues get the birthday without its year, and the phone only when its owner shows it. */
  person: User;
  team?: { id: number; name: string; name_en?: string; /** They lead it. */ leads: boolean };
  /** The projects they are in that this viewer sees too, the ones still going first. */
  projects: { id: number; name: string; name_en?: string; /** They lead it. */ leads: boolean; done: boolean }[];
}
