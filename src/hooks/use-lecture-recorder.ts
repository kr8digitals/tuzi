import { useCallback, useEffect, useRef, useState } from "react";

import { MAX_RECORDING_SECONDS } from "@/lib/study";

type Transcribe = (form: FormData) => Promise<{ text: string; error: string | null }>;
type Phase = "idle" | "recording" | "paused" | "finishing";

// A lecture is cut into self-contained slices so each can be written up while class continues.
const SEGMENT_SECONDS = 240;

export type RecordingResult = { transcript: string; seconds: number; failedSegments: number };

export function useLectureRecorder(transcribe: Transcribe) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const continuing = useRef(false);
  const segmentSeconds = useRef(0);
  const totalSeconds = useRef(0);
  const segmentIndex = useRef(0);
  const parts = useRef<string[]>([]);
  const failed = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const lastSegmentDone = useRef<(() => void) | null>(null);
  const wakeLock = useRef<WakeLockSentinel | null>(null);
  const autoStop = useRef<(() => void) | null>(null);

  const startSegment = useCallback(() => {
    const media = stream.current;
    if (!media) return;
    const rec = new MediaRecorder(media);
    const chunks: Blob[] = [];
    rec.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    rec.onstop = () => {
      const type = rec.mimeType || "audio/webm";
      const ext = type.includes("mp4") ? "mp4" : type.includes("ogg") ? "ogg" : "webm";
      const index = segmentIndex.current++;
      const blob = new Blob(chunks, { type });
      queue.current = queue.current.then(async () => {
        if (blob.size < 2000) return;
        try {
          const form = new FormData();
          form.append("audio", new File([blob], `segment-${index}.${ext}`, { type }));
          const result = await transcribe(form);
          if (result.error) failed.current += 1;
          else parts.current[index] = result.text;
        } catch {
          failed.current += 1;
        }
      });
      if (continuing.current) startSegment();
      else lastSegmentDone.current?.();
    };
    segmentSeconds.current = 0;
    recorder.current = rec;
    rec.start();
  }, [transcribe]);

  const start = useCallback(async () => {
    const media = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.current = media;
    parts.current = [];
    failed.current = 0;
    segmentIndex.current = 0;
    totalSeconds.current = 0;
    queue.current = Promise.resolve();
    continuing.current = true;
    setSeconds(0);
    startSegment();
    setPhase("recording");
    try {
      wakeLock.current = (await navigator.wakeLock?.request("screen")) ?? null;
    } catch {
      wakeLock.current = null;
    }
  }, [startSegment]);

  const pause = useCallback(() => {
    recorder.current?.pause();
    setPhase("paused");
  }, []);

  const resume = useCallback(() => {
    recorder.current?.resume();
    setPhase("recording");
  }, []);

  const stop = useCallback(async (): Promise<RecordingResult> => {
    setPhase("finishing");
    continuing.current = false;
    const rec = recorder.current;
    if (rec && rec.state !== "inactive") {
      await new Promise<void>((resolve) => {
        lastSegmentDone.current = resolve;
        rec.stop();
      });
    }
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    void wakeLock.current?.release().catch(() => undefined);
    await queue.current;
    const result = {
      transcript: parts.current.filter(Boolean).join("\n\n"),
      seconds: totalSeconds.current,
      failedSegments: failed.current,
    };
    setPhase("idle");
    return result;
  }, []);

  const onAutoStop = useCallback((handler: () => void) => {
    autoStop.current = handler;
  }, []);

  useEffect(() => {
    if (phase !== "recording") return;
    const timer = window.setInterval(() => {
      totalSeconds.current += 1;
      segmentSeconds.current += 1;
      setSeconds(totalSeconds.current);
      if (totalSeconds.current >= MAX_RECORDING_SECONDS) autoStop.current?.();
      else if (segmentSeconds.current >= SEGMENT_SECONDS) recorder.current?.stop();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(
    () => () => {
      continuing.current = false;
      stream.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  return { phase, seconds, start, pause, resume, stop, onAutoStop };
}
