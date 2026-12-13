import { DEFAULT_VOICE_ID, voiceById } from "@/lib/voices";

const key = (userId: string) => `tuzi.voice.${userId}`;

export function getSelectedVoiceId(userId: string | null | undefined): string {
  if (!userId || typeof window === "undefined") return DEFAULT_VOICE_ID;
  try {
    return window.localStorage.getItem(key(userId)) || DEFAULT_VOICE_ID;
  } catch {
    return DEFAULT_VOICE_ID;
  }
}

export function setSelectedVoiceId(userId: string, voiceId: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key(userId), voiceId);
  } catch {
    // ignore storage failures
  }
}

export function getSelectedVoice(userId: string | null | undefined) {
  return voiceById(getSelectedVoiceId(userId));
}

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
