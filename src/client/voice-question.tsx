import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

export function VoiceQuestion({ onTranscript, disabled }: { onTranscript: (text: string) => void; disabled: boolean }) {
  const browser = window as SpeechWindow;
  const SpeechRecognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  const session = useRef<Recognition | null>(null);
  const [phase, setPhase] = useState<"idle" | "listening" | "processing">("idle");
  const [notice, setNotice] = useState("");

  useEffect(() => () => {
    const active = session.current;
    if (!active) return;
    session.current = null;
    active.onend = null;
    active.onresult = null;
    active.onerror = null;
    active.abort();
  }, []);

  if (!SpeechRecognition) return <p className="form-note">Voice input is unavailable in this browser. You can type your question.</p>;

  function toggle() {
    if (session.current) {
      setPhase("processing");
      session.current.stop();
      return;
    }
    if (!SpeechRecognition) return;
    const recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;
    let responded = false;
    recognition.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript.trim().slice(0, 240);
      if (!text) return;
      responded = true;
      onTranscript(text);
      setNotice("Review or edit the question before sending.");
    };
    recognition.onerror = ({ error }) => {
      responded = true;
      setNotice(error === "not-allowed" || error === "service-not-allowed"
        ? "Microphone or speech access was denied. You can type your question."
        : "Speech recognition is unavailable. You can type your question.");
    };
    recognition.onend = () => {
      session.current = null;
      setPhase("idle");
      if (!responded) setNotice("No speech was recognized. Try again or type your question.");
    };
    session.current = recognition;
    setNotice("");
    try {
      recognition.start();
      setPhase("listening");
    } catch {
      session.current = null;
      setPhase("idle");
      setNotice("Could not start voice input. You can type your question.");
    }
  }

  return <div className="voice-question">
    <button type="button" className="button subtle" onClick={toggle} disabled={disabled || phase === "processing"}>
      {phase === "listening" ? <Square size={14} /> : <Mic size={15} />}
      {phase === "listening" ? "Stop listening" : "Use microphone"}
    </button>
    <p className="form-note" role="status">{phase === "listening" ? "Listening…" : phase === "processing" ? "Processing speech…" : notice}</p>
  </div>;
}
