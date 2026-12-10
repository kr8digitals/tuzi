import { cn } from "@/lib/utils";

export const AVATARS = ["violet", "sun", "coral", "mint"] as const;
export type AvatarColor = (typeof AVATARS)[number];
export type Mood = "happy" | "thinking" | "cheer" | "oops";

const FILL: Record<AvatarColor, string> = {
  violet: "var(--primary)",
  sun: "var(--sun)",
  coral: "var(--coral)",
  mint: "var(--success)",
};

export function isAvatar(value: string): value is AvatarColor {
  return (AVATARS as readonly string[]).includes(value);
}

// The tutor's face: a friendly rabbit whose colour the student picks and whose mouth follows the mood.
export function Mascot({
  color = "violet",
  mood = "happy",
  className,
}: {
  color?: AvatarColor | string;
  mood?: Mood;
  className?: string;
}) {
  const fill = FILL[isAvatar(color) ? color : "violet"];
  const ink = "var(--mascot-ink)";
  return (
    <svg viewBox="0 0 96 96" className={cn("size-12 shrink-0", className)} aria-hidden="true">
      <g transform={mood === "cheer" ? "rotate(-6 48 60)" : undefined}>
        <rect x="26" y="4" width="16" height="42" rx="8" fill={fill} />
        <rect x="54" y="4" width="16" height="42" rx="8" fill={fill} />
        <rect x="31" y="11" width="6" height="26" rx="3" fill="white" opacity="0.55" />
        <rect x="59" y="11" width="6" height="26" rx="3" fill="white" opacity="0.55" />
        <circle cx="48" cy="58" r="32" fill={fill} />
        <ellipse cx="48" cy="66" rx="20" ry="15" fill="white" opacity="0.9" />
        {mood === "thinking" ? (
          <>
            <path d="M32 52h10" stroke={ink} strokeWidth="4" strokeLinecap="round" />
            <circle cx="60" cy="52" r="4.5" fill={ink} />
          </>
        ) : mood === "cheer" ? (
          <>
            <path d="M31 54q5-7 10 0" stroke={ink} strokeWidth="4" strokeLinecap="round" fill="none" />
            <path d="M55 54q5-7 10 0" stroke={ink} strokeWidth="4" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <>
            <circle cx="36" cy="52" r="4.5" fill={ink} />
            <circle cx="60" cy="52" r="4.5" fill={ink} />
          </>
        )}
        <ellipse cx="48" cy="61" rx="3.5" ry="2.5" fill={ink} />
        {mood === "oops" ? (
          <path d="M41 73q7-6 14 0" stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none" />
        ) : mood === "cheer" ? (
          <path d="M40 67q8 12 16 0z" fill={ink} />
        ) : (
          <path d="M41 68q7 7 14 0" stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none" />
        )}
      </g>
    </svg>
  );
}
