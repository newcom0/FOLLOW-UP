// The person in a circle: the letter and the job in the site's language.
import { isValidElement, type ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { jobOf, personFace } from "@/features/nodes-map/faces";
import type { User } from "@/shared/api/types";

const sara = { id: 5, name: "سارة علي", name_en: "Sara Ali", role: "employee", title: "مطورة واجهات" } as User;
const letter = (face: unknown) => (isValidElement(face) ? ([(face as ReactElement<{ children: unknown }>).props.children].flat().at(-1) as unknown) : null);

describe("a person's circle", () => {
  it("has the first letter of the name people read", () => {
    expect(letter(personFace(sara, "ar"))).toBe("س");
    expect(letter(personFace(sara, "en"))).toBe("S");
    expect(letter(personFace({ id: 6, name: "علي" }, "en"))).toBe("ع"); // no English name: the one there is
  });

  it("says the title, and in English the job when the title is only Arabic", () => {
    expect(jobOf(sara, "ar")).toBe("مطورة واجهات");
    expect(jobOf(sara, "en")).toBe("Developer");
    expect(jobOf({ ...sara, title: "Front-end developer" }, "en")).toBe("Front-end developer");
    expect(jobOf({ ...sara, title: "" }, "ar")).toBe("مطوّر");
  });
});
