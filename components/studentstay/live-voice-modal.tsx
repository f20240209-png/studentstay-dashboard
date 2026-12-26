"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  PhoneOutgoing,
  Play,
  Send,
  Volume2,
  X,
} from "lucide-react";
import { formatAud } from "@/lib/scoring";
import type { ScoredProperty, TranscriptTurn, UserProfile } from "@/lib/types";

type CallMode = "OUTBOUND_ENQUIRY" | "INBOUND_CALLBACK" | "OUTBOUND_CANCELLATION";

type Props = {
  property: ScoredProperty;
  profile: UserProfile;
  groupSize: number;
  isGroupSearch: boolean;
  initialMode?: CallMode;
  workspaceId: string;
  onClose: () => void;
  onCallCompleted: (updatedSnapshot: unknown) => void;
};

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export default function LiveVoiceModal({
  property,
  profile,
  groupSize,
  isGroupSearch,
  initialMode = "OUTBOUND_ENQUIRY",
  workspaceId,
  onClose,
  onCallCompleted,
}: Props) {
  const [callMode, setCallMode] = useState<CallMode>(initialMode);
  const [status, setStatus] = useState<"IDLE" | "RINGING" | "CONNECTED" | "SAVING">("IDLE");
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [agencyInput, setAgencyInput] = useState("");
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [synthesizingVoice, setSynthesizingVoice] = useState(false);
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, thinking]);

  useEffect(() => {
    if (status !== "CONNECTED") return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [status]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      recognitionRef.current?.stop();
    };
  }, []);

  function playRingTone() {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.frequency.value = 400;
      osc2.frequency.value = 450;
      gain.gain.value = 0.08;
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start();
      osc2.start();
      setTimeout(() => {
        osc1.stop();
        osc2.stop();
        void ctx.close();
      }, 850);
    } catch {
      // Ignore if browser blocks audio context prior to gesture
    }
  }

  async function prefetchNeuralBlobUrl(
    text: string,
    speakerRole: "AI_AGENT" | "AGENCY"
  ): Promise<string | null> {
    try {
      const res = await fetch("/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, speakerRole }),
      });
      if (!res.ok) return null;
      const blob = await res.blob();
      return URL.createObjectURL(blob);
    } catch {
      return null;
    }
  }

  async function playBlobUrl(url: string): Promise<void> {
    await new Promise<void>((resolve) => {
      const audio = new Audio(url);
      audioRef.current = audio;
      setAiSpeaking(true);
      const cleanup = () => {
        setAiSpeaking(false);
        URL.revokeObjectURL(url);
        if (audioRef.current === audio) audioRef.current = null;
        resolve();
      };
      audio.onended = cleanup;
      audio.onerror = cleanup;
      audio.play().catch(cleanup);
    });
  }

  async function speakOutLoud(
    text: string,
    speakerRole: "AI_AGENT" | "AGENCY" = "AI_AGENT"
  ): Promise<void> {
    if (typeof window === "undefined") return;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    // 1. Primary: Gemini 3.8 Neural Voice (/api/voice/tts)
    setSynthesizingVoice(true);
    const blobUrl = await prefetchNeuralBlobUrl(text, speakerRole);
    setSynthesizingVoice(false);

    if (blobUrl) {
      await playBlobUrl(blobUrl);
      return;
    }

    // 2. Offline Fallback if GEMINI_API_KEY is missing
    await new Promise<void>((resolve) => {
      if (!("speechSynthesis" in window)) {
        resolve();
        return;
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "en-AU";
      utter.rate = 1.03;
      setAiSpeaking(true);
      utter.onend = () => {
        setAiSpeaking(false);
        resolve();
      };
      utter.onerror = () => {
        setAiSpeaking(false);
        resolve();
      };
      window.speechSynthesis.speak(utter);
    });
  }

  function fmtSec(s: number) {
    const m = String(Math.floor(s / 60)).padStart(2, "0");
    const r = String(s % 60).padStart(2, "0");
    return `${m}:${r}`;
  }

  function startCall() {
    setStatus("RINGING");
    setTurns([]);
    setElapsedSec(0);
    playRingTone();

    const firstName = profile.name.split(" ")[0] || "Anup";
    let agencyGreeting = "";
    let openingAi = "";
    const initialTurns: TranscriptTurn[] = [];

    if (callMode === "INBOUND_CALLBACK") {
      openingAi = `Hello! You've reached ${profile.name}'s Homivo accommodation assistant on ${profile.aiAgentPhone}. Who am I speaking with today?`;
      initialTurns.push({
        speaker: "AI_AGENT",
        speakerName: `Homivo (for ${profile.name})`,
        text: openingAi,
        timestamp: "00:01",
      });
    } else if (callMode === "OUTBOUND_CANCELLATION") {
      agencyGreeting = `Hello, ${property.agencyName}, ${property.agentContactName} speaking.`;
      initialTurns.push({
        speaker: "AGENCY",
        speakerName: `${property.agentContactName} (${property.agencyName})`,
        text: agencyGreeting,
        timestamp: "00:01",
      });
      openingAi = `Hi ${property.agentContactName}, I'm ${firstName}'s Homivo assistant calling from ${profile.aiAgentPhone} regarding reference ${property.referenceCode} for ${property.title}. ${firstName} has finalized another option closer to campus, so I'm calling to politely withdraw their enquiry so you can offer the room to someone else.`;
      initialTurns.push({
        speaker: "AI_AGENT",
        speakerName: `Homivo (for ${profile.name})`,
        text: openingAi,
        timestamp: "00:05",
      });
    } else {
      agencyGreeting = `Good afternoon, ${property.agencyName} leasing desk, ${property.agentContactName} speaking.`;
      initialTurns.push({
        speaker: "AGENCY",
        speakerName: `${property.agentContactName} (${property.agencyName})`,
        text: agencyGreeting,
        timestamp: "00:01",
      });
      openingAi =
        isGroupSearch && groupSize > 1
          ? `Hi ${property.agentContactName}! I'm ${firstName}'s Homivo assistant calling on ${profile.aiAgentPhone}. ${firstName} and ${groupSize - 1} friends—a group of ${groupSize} people—are interested in sharing ${property.title} in ${property.suburb}. Could you confirm you accept a joint group lease for ${groupSize} co-tenants, and verify the weekly rent and whether bills are included?`
          : `Hi ${property.agentContactName}! I'm ${firstName}'s Homivo assistant calling on ${profile.aiAgentPhone} about ${property.title} in ${property.suburb}. Could you confirm the weekly rent and whether electricity, water, and Wi-Fi bills are included?`;
      initialTurns.push({
        speaker: "AI_AGENT",
        speakerName: `Homivo (for ${profile.name})`,
        text: openingAi,
        timestamp: "00:05",
      });
    }

    // Pre-fetch both voices in parallel while phone rings so there's zero pause between speakers!
    const agencyAudioPromise = agencyGreeting
      ? prefetchNeuralBlobUrl(agencyGreeting, "AGENCY")
      : Promise.resolve(null);
    const aiAudioPromise = prefetchNeuralBlobUrl(openingAi, "AI_AGENT");

    setTimeout(async () => {
      setStatus("CONNECTED");
      setTurns(initialTurns);

      if (agencyGreeting) {
        setSynthesizingVoice(true);
        const agUrl = await agencyAudioPromise;
        setSynthesizingVoice(false);
        if (agUrl) await playBlobUrl(agUrl);
      }

      setSynthesizingVoice(true);
      const aiUrl = await aiAudioPromise;
      setSynthesizingVoice(false);
      if (aiUrl) {
        await playBlobUrl(aiUrl);
      } else {
        await speakOutLoud(openingAi, "AI_AGENT");
      }
    }, 850);
  }

  async function sendAgencyReply(textToSend = agencyInput) {
    const clean = textToSend.trim();
    if (!clean || thinking || status !== "CONNECTED") return;
    setAgencyInput("");

    const agencyTurn: TranscriptTurn = {
      speaker: "AGENCY",
      speakerName: `${property.agentContactName} (You Roleplaying Agency)`,
      text: clean,
      timestamp: fmtSec(elapsedSec),
    };
    const updatedTurns = [...turns, agencyTurn];
    setTurns(updatedTurns);
    setThinking(true);

    try {
      const res = await fetch("/api/voice/turn", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": workspaceId,
        },
        body: JSON.stringify({
          propertyId: property.id,
          callMode,
          turns,
          agencyUtterance: clean,
        }),
      });
      const data = (await res.json()) as {
        aiReply?: string;
        shouldEndCall?: boolean;
      };
      const aiText =
        data.aiReply ||
        "Thanks for confirming those details—I have updated the property report!";

      const aiTurn: TranscriptTurn = {
        speaker: "AI_AGENT",
        speakerName: `Homivo (for ${profile.name})`,
        text: aiText,
        timestamp: fmtSec(elapsedSec + 2),
      };
      const afterAi = [...updatedTurns, aiTurn];
      setTurns(afterAi);
      setThinking(false);
      await speakOutLoud(aiText);

      if (data.shouldEndCall) {
        await finishAndSaveReport(afterAi);
      }
    } catch {
      setThinking(false);
    }
  }

  function toggleMic() {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition })
        .webkitSpeechRecognition;

    if (!SpeechRec) {
      alert(
        "Browser microphone recognition requires Chrome/Edge/Safari. You can also tap any quick-reply chip or type below!"
      );
      return;
    }

    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    const rec = new SpeechRec();
    rec.lang = "en-AU";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;
    setListening(true);

    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? "";
      setListening(false);
      if (transcript.trim()) {
        void sendAgencyReply(transcript);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  async function finishAndSaveReport(finalTurns = turns) {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    recognitionRef.current?.stop();
    setStatus("SAVING");

    const res = await fetch("/api/voice/complete", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-id": workspaceId,
      },
      body: JSON.stringify({
        propertyId: property.id,
        callMode,
        turns: finalTurns,
        durationSec: Math.max(18, elapsedSec),
      }),
    });
    const snapshot = await res.json();
    onCallCompleted(snapshot);
    onClose();
  }

  const quickAgencyChips =
    callMode === "OUTBOUND_CANCELLATION"
      ? [
          "No worries at all, thanks for letting us know! I'll close their enquiry right away.",
          "Thanks for calling—I've removed their number from our callback list.",
        ]
      : [
          `Rent is ${formatAud(property.weeklyRent)} per week and all bills plus NBN Wi-Fi are included.`,
          `Bond is ${formatAud(property.bond)} lodged with the RTBA, and we have video inspections open Thursday at 3pm.`,
          "Rent was actually bumped up to $465 per week, and bills are excluded.",
          "To hold the room today, transfer an $800 deposit via PayID right now before inspecting.",
        ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-3xl bg-[#FCFBF8] shadow-2xl border border-[#E3E5DC] overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header — Light Eucalyptus Sage & Warm Sand */}
        <div className="bg-[#EAF4F0] border-b border-[#C3DFD5] px-6 py-4 text-[#26322E] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`h-10 w-10 rounded-full flex items-center justify-center text-white ${
                status === "CONNECTED"
                  ? "bg-[#3D8B74] voice-pulse"
                  : "bg-[#3D8B74]"
              }`}
            >
              {callMode === "INBOUND_CALLBACK" ? (
                <PhoneIncoming className="h-5 w-5 text-white" />
              ) : (
                <PhoneOutgoing className="h-5 w-5 text-white" />
              )}
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-[#2A6856] font-extrabold">
                Gemini 3.8 Neural Voice · Live Two-Way Landlord Call
              </div>
              <div className="text-base font-extrabold text-[#26322E]">
                {property.title} · {property.agencyName}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#576660] hover:bg-white/70 hover:text-[#26322E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switcher when IDLE */}
        {status === "IDLE" && (
          <div className="p-6 space-y-5">
            <p className="text-sm text-slate-600">
              Test your AI Voice Agent live using your speaker &amp; microphone! Roleplay as{" "}
              <strong>{property.agentContactName}</strong> at{" "}
              <strong>{property.agencyName}</strong> ({property.agencyPhone}) while your AI Agent calls from{" "}
              <strong>{profile.aiAgentPhone}</strong>.
            </p>

            <div className="grid sm:grid-cols-3 gap-3">
              {(
                [
                  {
                    id: "OUTBOUND_ENQUIRY" as const,
                    title: "1. Outbound AI Enquiry",
                    desc: "AI calls agency to verify weekly rent, bills, bond & inspections",
                  },
                  {
                    id: "INBOUND_CALLBACK" as const,
                    title: "2. Inbound Agency Callback",
                    desc: "Agency calls AI's +61 3 number; AI answers on your behalf",
                  },
                  {
                    id: "OUTBOUND_CANCELLATION" as const,
                    title: "3. Polite Rejection Call",
                    desc: "AI calls agency to say you chose another room (zero awkwardness!)",
                  },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCallMode(m.id)}
                  className={`rounded-xl border p-3.5 text-left transition ${
                    callMode === m.id
                      ? "border-blue-600 bg-blue-50/80 ring-2 ring-blue-600/20"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900">{m.title}</div>
                  <div className="text-xs text-slate-500 mt-1">{m.desc}</div>
                </button>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={startCall}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-3 text-sm font-semibold text-white shadow-md transition"
              >
                <Phone className="h-4 w-4" />
                Start Live Voice Call Now
              </button>
            </div>
          </div>
        )}

        {status === "RINGING" && (
          <div className="p-12 text-center space-y-3">
            <div className="mx-auto h-16 w-16 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center voice-pulse">
              <Phone className="h-7 w-7" />
            </div>
            <div className="text-lg font-bold text-slate-900">
              Dialing {property.agencyPhone}...
            </div>
            <div className="text-xs text-slate-500">
              Caller ID: {profile.aiAgentPhone} (Homivo Voice Line)
            </div>
          </div>
        )}

        {(status === "CONNECTED" || status === "SAVING") && (
          <>
            {/* Live Call Status Bar */}
            <div className="bg-slate-900 px-6 py-2.5 text-xs text-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                <span>
                  Connected · {fmtSec(elapsedSec)} ·{" "}
                  {synthesizingVoice
                    ? "Synthesizing Gemini Neural Voice..."
                    : aiSpeaking
                      ? "Gemini Neural Voice speaking..."
                      : listening
                        ? "Listening to your mic..."
                        : "Your turn (speak as Agency Manager)"}
                </span>
              </div>
              {aiSpeaking && (
                <span className="inline-flex items-center gap-1 text-blue-300">
                  <Volume2 className="h-3.5 w-3.5" /> Audio Out
                </span>
              )}
            </div>

            {/* Live Dialogue Stream */}
            <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-slate-50 min-h-[240px]">
              {turns.map((t, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                    t.speaker === "AI_AGENT"
                      ? "bg-blue-600 text-white self-start rounded-tl-sm"
                      : "bg-white border border-slate-200 text-slate-800 self-end ml-auto rounded-tr-sm"
                  }`}
                >
                  <div
                    className={`text-[11px] font-semibold mb-0.5 flex items-center gap-1 ${
                      t.speaker === "AI_AGENT" ? "text-blue-100" : "text-slate-400"
                    }`}
                  >
                    {t.speaker === "AI_AGENT" && <Bot className="h-3 w-3" />}
                    {t.speakerName} · {t.timestamp}
                  </div>
                  <div>{t.text}</div>
                </div>
              ))}
              {thinking && (
                <div className="text-xs text-slate-500 italic">
                  Homivo is formulating spoken response...
                </div>
              )}
              <div ref={scrollRef} />
            </div>

            {/* Quick Roleplay Prompts for Fast Pitching */}
            <div className="border-t border-slate-200 bg-white px-5 py-3 space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Speak via Mic OR Tap a Simulated Agency Response (Including Scam Test):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {quickAgencyChips.map((chip, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={thinking || status === "SAVING"}
                    onClick={() => void sendAgencyReply(chip)}
                    className="rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 px-2.5 py-1 text-xs text-slate-700 text-left transition"
                  >
                    <Play className="inline h-3 w-3 mr-1 text-blue-600" />
                    {chip}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={toggleMic}
                  disabled={thinking || status === "SAVING"}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition ${
                    listening
                      ? "bg-red-600 text-white animate-pulse"
                      : "bg-slate-900 text-white hover:bg-slate-800"
                  }`}
                >
                  {listening ? (
                    <>
                      <MicOff className="h-4 w-4" /> Stop Mic
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4" /> Speak via Mic
                    </>
                  )}
                </button>

                <input
                  type="text"
                  value={agencyInput}
                  onChange={(e) => setAgencyInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void sendAgencyReply();
                    }
                  }}
                  placeholder="Or type what the leasing agent says on the phone..."
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />

                <button
                  type="button"
                  disabled={!agencyInput.trim() || thinking}
                  onClick={() => void sendAgencyReply()}
                  className="rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 p-2.5 text-white"
                >
                  <Send className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  disabled={status === "SAVING"}
                  onClick={() => void finishAndSaveReport()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3.5 py-2.5 text-xs font-semibold text-white"
                >
                  <PhoneOff className="h-4 w-4" />
                  {status === "SAVING" ? "Extracting Report..." : "End & Save Report"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
