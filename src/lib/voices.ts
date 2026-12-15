// Voice catalog for Tuzi. Voice IDs are Gemini prebuilt voice names by default.
// Lovable can swap `voiceId` values to any supported provider voice IDs and
// adjust the speak endpoint mapping without changing the UI.
export type PlanId = "starter" | "pro" | "premium";
export type VoiceGender = "female" | "male" | "neutral";
export type VoiceAccent = "neutral" | "american" | "british" | "african" | "australian";

export type VoiceOption = {
  id: string;
  name: string;
  voiceId: string; // provider voice name/id
  gender: VoiceGender;
  accent: VoiceAccent;
  description: string;
  plans: PlanId[]; // plans that can use this voice (starter included in all higher)
};

export const DEFAULT_VOICE_ID = "tuzi-default";

export const VOICE_CATALOG: VoiceOption[] = [
  {
    id: "tuzi-default",
    name: "Tuzi",
    voiceId: "Kore",
    gender: "neutral",
    accent: "neutral",
    description: "Tuzi's default voice — warm, clear, and steady.",
    plans: ["starter", "pro", "premium"],
  },

  // Starter (included in all plans): +6 = 3 female, 3 male
  {
    id: "aoede",
    name: "Aoede",
    voiceId: "Aoede",
    gender: "female",
    accent: "neutral",
    description: "Warm and friendly.",
    plans: ["starter", "pro", "premium"],
  },
  {
    id: "leda",
    name: "Leda",
    voiceId: "Leda",
    gender: "female",
    accent: "neutral",
    description: "Clear and encouraging.",
    plans: ["starter", "pro", "premium"],
  },
  {
    id: "zephyr",
    name: "Zephyr",
    voiceId: "Zephyr",
    gender: "female",
    accent: "neutral",
    description: "Bright and upbeat.",
    plans: ["starter", "pro", "premium"],
  },
  {
    id: "puck",
    name: "Puck",
    voiceId: "Puck",
    gender: "male",
    accent: "neutral",
    description: "Friendly and easygoing.",
    plans: ["starter", "pro", "premium"],
  },
  {
    id: "charon",
    name: "Charon",
    voiceId: "Charon",
    gender: "male",
    accent: "neutral",
    description: "Calm and confident.",
    plans: ["starter", "pro", "premium"],
  },
  {
    id: "fenrir",
    name: "Fenrir",
    voiceId: "Fenrir",
    gender: "male",
    accent: "neutral",
    description: "Deep and focused.",
    plans: ["starter", "pro", "premium"],
  },

  // Pro additions (+5 more to reach 12 total): 2 female, 3 male? Pro total = default + 11 (5M, 6F)
  // Starter gives 3F+3M. Need +3F +2M = 5 more, total 11.
  {
    id: "callirrhoe",
    name: "Callirrhoe",
    voiceId: "Callirrhoe",
    gender: "female",
    accent: "neutral",
    description: "Gentle and reassuring.",
    plans: ["pro", "premium"],
  },
  {
    id: "despina",
    name: "Despina",
    voiceId: "Despina",
    gender: "female",
    accent: "neutral",
    description: "Soft and patient.",
    plans: ["pro", "premium"],
  },
  {
    id: "erinome",
    name: "Erinome",
    voiceId: "Erinome",
    gender: "female",
    accent: "american",
    description: "Crisp American accent.",
    plans: ["pro", "premium"],
  },
  {
    id: "orus",
    name: "Orus",
    voiceId: "Orus",
    gender: "male",
    accent: "neutral",
    description: "Steady and clear.",
    plans: ["pro", "premium"],
  },
  {
    id: "iapetus",
    name: "Iapetus",
    voiceId: "Iapetus",
    gender: "male",
    accent: "british",
    description: "Measured British accent.",
    plans: ["pro", "premium"],
  },

  // Premium additions (+8 more to reach 20 total): 4 male, 4 female, some accents
  // After pro: 6F + 5M + default = 12. Need +4F +4M = 8, total 20.
  {
    id: "algenib",
    name: "Algenib",
    voiceId: "Algenib",
    gender: "female",
    accent: "british",
    description: "Bright British accent.",
    plans: ["premium"],
  },
  {
    id: "rasalgethi",
    name: "Rasalgethi",
    voiceId: "Rasalgethi",
    gender: "female",
    accent: "african",
    description: "Warm African accent.",
    plans: ["premium"],
  },
  {
    id: "laomedeia",
    name: "Laomedeia",
    voiceId: "Laomedeia",
    gender: "female",
    accent: "american",
    description: "Lively American accent.",
    plans: ["premium"],
  },
  {
    id: "pulcherrima",
    name: "Pulcherrima",
    voiceId: "Pulcherrima",
    gender: "female",
    accent: "australian",
    description: "Relaxed Australian accent.",
    plans: ["premium"],
  },
  {
    id: "achird",
    name: "Achird",
    voiceId: "Achird",
    gender: "male",
    accent: "american",
    description: "Confident American accent.",
    plans: ["premium"],
  },
  {
    id: "zubenelgenubi",
    name: "Zuben",
    voiceId: "Zubenelgenubi",
    gender: "male",
    accent: "african",
    description: "Grounded African accent.",
    plans: ["premium"],
  },
  {
    id: "sadalachbia",
    name: "Sadachbia",
    voiceId: "Sadachbia",
    gender: "male",
    accent: "british",
    description: "Calm British accent.",
    plans: ["premium"],
  },
  {
    id: "alnilam",
    name: "Alnilam",
    voiceId: "Alnilam",
    gender: "male",
    accent: "australian",
    description: "Easy Australian accent.",
    plans: ["premium"],
  },
];

export function voicesForPlan(plan: PlanId): VoiceOption[] {
  return VOICE_CATALOG.filter((v) => v.plans.includes(plan));
}

export function voiceById(id: string | null | undefined): VoiceOption {
  return VOICE_CATALOG.find((v) => v.id === id) ?? VOICE_CATALOG[0]!;
}

// The voice a plan may actually use: a voice outside the plan falls back to the default.
export function voiceForPlan(id: string | null | undefined, plan: string | null | undefined): VoiceOption {
  const planId: PlanId = plan === "pro" || plan === "premium" ? plan : "starter";
  const voice = voiceById(id);
  return voice.plans.includes(planId) ? voice : VOICE_CATALOG[0]!;
}

export function voiceCounts(plan: PlanId) {
  const voices = voicesForPlan(plan);
  const male = voices.filter((v) => v.gender === "male").length;
  const female = voices.filter((v) => v.gender === "female").length;
  return { total: voices.length, male, female, hasDefault: true };
}

export function describeVoicePlanBenefits(plan: PlanId): string {
  const c = voiceCounts(plan);
  const accents =
    plan === "premium"
      ? ", including accented voices"
      : plan === "pro"
        ? ", including accented voices"
        : "";
  return `${c.total} voices total (Tuzi default + ${c.male} male, ${c.female} female${accents})`;
}
