// The tutorials (Yasser, 19 December 2026: a tutorial for every planet, the projects one detailed): which tour a page
// plays, where the projects tour starts, and that every step says something in both languages.
import { describe, expect, it } from "vitest";
import { ALL_TOURS, placeOf, PROJECTS_TOUR, tourFor } from "@/features/guide/tours";
import { NAV } from "@/shared/lib/access";

describe("which tour a page plays", () => {
  it("knows the projects tour's four places from the address", () => {
    expect(placeOf("/", "")).toBe("galaxy");
    expect(placeOf("/", "?project=3")).toBe("project");
    expect(placeOf("/", "?project=3&track=2")).toBe("track");
    expect(placeOf("/projects/3", "?view=all")).toBe("board");
    expect(placeOf("/tasks/12", "")).toBe("task");
    expect(placeOf("/chat/p-3", "")).toBe("chat");
    expect(placeOf("/login", "")).toBeNull();
  });

  it("starts the projects tour where you are in it", () => {
    for (const place of ["galaxy", "project", "track", "board"]) {
      const found = tourFor(place)!;
      expect(found.tour).toBe(PROJECTS_TOUR);
      expect(PROJECTS_TOUR.steps[found.start].place).toBe(place);
    }
    expect(tourFor("galaxy")!.start).toBe(0);
  });

  it("has a tour for every planet of the menu", () => {
    for (const item of NAV.filter((n) => n.key !== "projects")) expect(tourFor(item.key), item.key).not.toBeNull();
  });
});

describe("the tours' words", () => {
  it("gives every step a title and a text in Arabic and English", () => {
    for (const tour of ALL_TOURS) {
      expect(tour.steps.length, tour.key).toBeGreaterThan(0);
      for (const step of tour.steps) {
        for (const text of [...step.title, ...step.body]) expect(text.trim().length, `${tour.key}: ${step.title[1]}`).toBeGreaterThan(1);
        expect(step.title[0]).toMatch(/[\u0600-\u06FF]/);
      }
    }
  });

  it("walks the projects tour in order: galaxy, project, track, back to the project, then the full task system", () => {
    const order = PROJECTS_TOUR.steps.map((s) => s.place).filter((p, i, all) => p !== all[i - 1]);
    expect(order).toEqual(["galaxy", "project", "track", "project", "board"]);
    expect(PROJECTS_TOUR.steps.length).toBeGreaterThanOrEqual(20);
  });
});
