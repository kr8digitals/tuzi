// Device-only voice preferences. The chosen voice itself is saved on the student's profile.

const AUTO_SPEAK_KEY = (userId: string) => `tuzi.autoSpeak.${userId}`;

export function getAutoSpeak(userId: string | null | undefined): boolean {
  if (!userId || typeof window === "undefined") return true;
  try {
    const v = window.localStorage.getItem(AUTO_SPEAK_KEY(userId));
    if (v === null) return true; // voice-first default
    return v === "1";
  } catch {
    return true;
  }
}

export function setAutoSpeak(userId: string, value: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AUTO_SPEAK_KEY(userId), value ? "1" : "0");
  } catch {
    // ignore
  }
}
