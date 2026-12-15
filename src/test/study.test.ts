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

import { missedQuestions, weakTopics, weekStart } from "@/lib/study";
import { transactionSettles } from "@/lib/payments";
import { voiceForPlan, voicesForPlan } from "@/lib/voices";

describe("weak topics", () => {
  const quizzes = [
    { id: "a", lecture_id: null, title: "Cells" },
    { id: "b", lecture_id: null, title: "Forces" },
  ];
  it("flags a quiz whose latest attempt is under 70% and clears it after a better one", () => {
    const attempts = [
      { quiz_id: "a", score: 5, total: 10, created_at: "2026-12-01T10:00:00Z" },
      { quiz_id: "b", score: 3, total: 10, created_at: "2026-12-01T10:00:00Z" },
      { quiz_id: "b", score: 7, total: 10, created_at: "2026-12-02T10:00:00Z" },
    ];
    expect(weakTopics(attempts, quizzes).map((w) => w.title)).toEqual(["Cells"]);
  });
  it("finds the questions answered wrongly", () => {
    const q = (answer_index: number) => ({ question: "q", options: ["x", "y"], answer_index, explanation: "" });
    expect(missedQuestions([q(0), q(1), q(0)], [{ q: 0, a: 0 }, { q: 2, a: 1 }, { q: 1, a: null }])).toEqual([1, 2]);
  });
  it("starts the week on Monday", () => {
    expect(weekStart(new Date("2026-12-13T23:00:00Z"))).toBe("2026-12-07");
  });
});

describe("payments and voices", () => {
  it("settles only on success for the exact amount and currency", () => {
    const payment = { amount: 3500, currency: "NGN" };
    expect(transactionSettles(payment, { status: "success", amount: 350000, currency: "NGN" })).toBe(true);
    expect(transactionSettles(payment, { status: "success", amount: 3500, currency: "NGN" })).toBe(false);
    expect(transactionSettles(payment, { status: "abandoned", amount: 350000, currency: "NGN" })).toBe(false);
  });
  it("gives Starter 7 voices, Pro 12 and Premium 20, and refuses voices outside the plan", () => {
    expect(voicesForPlan("starter")).toHaveLength(7);
    expect(voicesForPlan("pro")).toHaveLength(12);
    expect(voicesForPlan("premium")).toHaveLength(20);
    expect(voiceForPlan("alnilam", "starter").id).toBe("tuzi-default");
    expect(voiceForPlan("alnilam", "premium").id).toBe("alnilam");
  });
});
