// Single source of truth for the product name and public copy, so the product can be
// renamed without touching pages. Never hard-code the name or an institution elsewhere.
export const brand = {
  name: "Tuzi",
  tagline: "Your Personal AI Tutor",
  description:
    "Tuzi is the AI tutor that learns with you in class, then teaches and quizzes you anytime — from lecture to exam.",
  defaultAgentName: "Tuzi",
} as const;

// Founder-stated prices (naira). Pro and Premium are not confirmed, so they are not listed.
export const pricing = {
  currency: "₦",
  starterMonthly: 7000,
  launchOffer: 3500,
  launchOfferHours: 72,
} as const;

export const formatNaira = (amount: number) => `${pricing.currency}${amount.toLocaleString("en-NG")}`;
