// Single source of truth for the product name and public copy, so the product can be
// renamed without touching pages. Never hard-code the name or an institution elsewhere.
// Plans, prices and features are not here: they live in the database and are read through
// `pricingQuery`, so admins can change them without a code change.
export const brand = {
  name: "Tuzi",
  tagline: "Your Personal AI Tutor",
  description:
    "Tuzi is the AI tutor that learns with you in class, then teaches and quizzes you anytime — from lecture to exam.",
  defaultAgentName: "Tuzi",
  currency: "₦",
  fairUse:
    "Unlimited means fair use: one student's own study, one recording at a time, no shared or automated accounts.",
} as const;

export const formatNaira = (amount: number) => `${brand.currency}${amount.toLocaleString("en-NG")}`;

// What a student gets when the tutor is activated.
export const benefits = [
  { title: "A tutor you can talk to", body: "Ask your question out loud and hear the answer — anytime, anywhere." },
  { title: "From lecture to exam", body: "Record a class and get clear notes, a taught lesson and a practice quiz." },
  { title: "Study as much as you need", body: "Unlimited lectures, lessons, quizzes and tutor chats under fair use." },
  {
    title: "Your place in the global student network",
    body: "Join students from universities around the world learning with the same tutor, and connect with them as the network opens up.",
  },
] as const;
