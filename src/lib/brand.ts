// Single source of truth for the product name and public copy, so the product can be
// renamed without touching pages. Never hard-code the name or an institution elsewhere.
export const brand = {
  name: "Tuzi",
  tagline: "Your Personal AI Tutor",
  description:
    "Tuzi is the AI tutor that learns with you in class, then teaches and quizzes you anytime — from lecture to exam.",
  defaultAgentName: "Tuzi",
} as const;

// Founder-stated prices (naira). One plan for now, with no usage limits.
export const pricing = {
  currency: "₦",
  monthly: 7500,
  launchOffer: 3500, // first month only
  accessDays: 30,
} as const;

export const formatNaira = (amount: number) => `${pricing.currency}${amount.toLocaleString("en-NG")}`;

export const launchSaving = {
  amount: pricing.monthly - pricing.launchOffer,
  percent: Math.round(((pricing.monthly - pricing.launchOffer) / pricing.monthly) * 100),
} as const;

// What a student gets when the tutor is activated.
export const benefits = [
  {
    title: "A tutor you can talk to",
    body: "Ask your question out loud and hear the answer — anytime, anywhere.",
  },
  {
    title: "No limits",
    body: "Unlimited lectures, lessons, quizzes and tutor chats for every course you take.",
  },
  {
    title: "From lecture to exam",
    body: "Record a class and get clear notes, a taught lesson and a practice quiz.",
  },
  {
    title: "Your place in the global student network",
    body: "Join students from universities around the world learning with the same tutor, and connect with them as the network opens up.",
  },
] as const;
