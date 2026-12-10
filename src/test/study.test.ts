import { describe, expect, it } from "vitest";

import { computeStreak, gradeQuiz, normalizeMath, parseCourses, type Question } from "@/lib/study";

const q = (answer_index: number): Question => ({
  question: "?",
  options: ["a", "b", "c", "d"],
  answer_index,
  explanation: "",
});

describe("gradeQuiz", () => {
  it("counts correct answers and awards 10 points each", () => {
    const result = gradeQuiz([q(0), q(1), q(2)], [0, 3, 2]);
    expect(result).toMatchObject({ score: 2, total: 3, xp: 20, results: [true, false, true] });
  });

  it("treats a skipped question as wrong", () => {
    expect(gradeQuiz([q(0), q(1)], [null]).score).toBe(0);
  });
});

describe("computeStreak", () => {
  const now = new Date(2026, 11, 10, 9);
  const day = (offset: number) => new Date(2026, 11, 10 - offset, 15);

  it("counts consecutive days ending today", () => {
    expect(computeStreak([day(0), day(1), day(2), day(4)], now)).toBe(3);
  });

  it("keeps the streak alive when today has no activity yet", () => {
    expect(computeStreak([day(1), day(2)], now)).toBe(2);
  });

  it("resets after a missed day", () => {
    expect(computeStreak([day(2), day(3)], now)).toBe(0);
  });
});

describe("parseCourses", () => {
  it("splits a list into course codes and titles", () => {
    expect(parseCourses("PHY 101 - Mechanics, mth102: Calculus\nUse of English")).toEqual([
      { code: "PHY 101", title: "Mechanics" },
      { code: "MTH 102", title: "Calculus" },
      { code: "", title: "Use of English" },
    ]);
  });

  it("drops duplicates and uses the code when no title is given", () => {
    expect(parseCourses("CHM101, chm 101")).toEqual([{ code: "CHM 101", title: "CHM 101" }]);
  });
});

describe("normalizeMath", () => {
  it("rewrites bracketed maths so it renders", () => {
    expect(normalizeMath("So \\(F = ma\\) and\n\\[ a = \\frac{F}{m} \\]")).toBe(
      "So $$F = ma$$ and\n$$ a = \\frac{F}{m} $$",
    );
  });
});
