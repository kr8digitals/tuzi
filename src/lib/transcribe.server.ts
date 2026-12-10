import { transcribeAudio } from "@lovable.dev/ai-gateway";

export async function transcribeBlob(file: File): Promise<string> {
  const result = await transcribeAudio({ model: "openai/gpt-transcribe", file });
  return (typeof result === "string" ? result : result.text).trim();
}
