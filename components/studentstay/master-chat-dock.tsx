"use client";

import React from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Globe,
  Loader2,
  MessageSquare,
  Mic,
  Sparkles,
} from "lucide-react";
import type { ScoredProperty, WorkspaceSnapshot } from "@/lib/types";

function renderInlineFormatted(line: string): React.ReactNode[] {
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={i} className="font-bold text-[#26322E]">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={i}
          className="rounded bg-[#EAF4F0] px-1.5 py-0.5 text-[11px] font-bold text-[#2A6856]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

function renderAssistantMarkdown(text: string): React.ReactNode {
  const lines = text.split(/\r?\n/);
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (
      trimmed.startsWith("|") &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|/.test(lines[i + 1])
    ) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i].trim());
        i++;
      }
      const parseCells = (row: string) =>
        row
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const headers = parseCells(tableLines[0]);
      const bodyRows = tableLines.slice(2).map(parseCells);
      elements.push(
        <div
          key={`tbl-${i}`}
          className="my-2 overflow-x-auto rounded-xl border border-[#E3E5DC]"
        >
          <table className="w-full text-left text-[11px] border-collapse">
            <thead className="bg-[#F2F1EA] text-[#26322E]">
              <tr>
                {headers.map((h, hi) => (
                  <th
                    key={hi}
                    className="px-2.5 py-1.5 font-bold whitespace-nowrap"
                  >
                    {renderInlineFormatted(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFE7]">
              {bodyRows.map((row, ri) => (
                <tr key={ri} className="bg-white">
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className="px-2.5 py-1.5 text-[#576660] align-top"
                    >
                      {renderInlineFormatted(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      elements.push(<hr key={`hr-${i}`} className="my-2 border-[#E3E5DC]" />);
      i++;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      elements.push(
        <div
          key={`h-${i}`}
          className="mt-2.5 mb-1 text-[13px] font-extrabold text-[#26322E]"
        >
          {renderInlineFormatted(headingMatch[2])}
        </div>
      );
      i++;
      continue;
    }

    const bulletMatch = trimmed.match(/^(?:[-*•]|\d+\.)\s+(.+)$/);
    if (bulletMatch) {
      elements.push(
        <div key={`li-${i}`} className="flex items-start gap-1.5 pl-1 my-0.5">
          <span className="text-[#3D8B74] font-extrabold select-none">•</span>
          <span className="flex-1">
            {renderInlineFormatted(bulletMatch[1])}
          </span>
        </div>
      );
      i++;
      continue;
    }

    elements.push(
      <p key={`p-${i}`} className="my-1">
        {renderInlineFormatted(trimmed)}
      </p>
    );
    i++;
  }

  return <div className="space-y-0.5">{elements}</div>;
}

type Props = {
  snapshot: WorkspaceSnapshot;
  commandInput: string;
  onChangeCommandInput: (value: string) => void;
  chatBusy: boolean;
  chatExpanded: boolean;
  onToggleChatExpanded: () => void;
  onSendCommand: (override?: string) => void;
  suggestedCommands: string[];
  quickSuburbFilter: string;
  onChangeQuickSuburbFilter: (value: string) => void;
  poolCount: number;
  suburbCounts: [string, number][];
  busy: boolean;
  onResetAllMelbourne: () => void;
  allKnownProperties: ScoredProperty[];
  onSelectProperty: (id: string) => void;
  chatEndRef: React.RefObject<HTMLDivElement | null>;
};

export default function MasterChatDock({
  snapshot,
  commandInput,
  onChangeCommandInput,
  chatBusy,
  chatExpanded,
  onToggleChatExpanded,
  onSendCommand,
  suggestedCommands,
  quickSuburbFilter,
  onChangeQuickSuburbFilter,
  poolCount,
  suburbCounts,
  busy,
  onResetAllMelbourne,
  allKnownProperties,
  onSelectProperty,
  chatEndRef,
}: Props) {
  return (
    <section className="rounded-3xl bg-[#FCFBF8] border border-[#C3DFD5] shadow-sm p-4 sm:p-5 space-y-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSendCommand();
        }}
        className="flex flex-wrap sm:flex-nowrap items-center gap-3"
      >
        <div className="h-10 w-10 rounded-full bg-[#3D8B74] text-white flex items-center justify-center shrink-0 shadow-2xs">
          <Mic className="h-4 w-4" />
        </div>

        <input
          type="text"
          value={commandInput}
          onChange={(e) => onChangeCommandInput(e.target.value)}
          placeholder='Ask or command your AI Voice Agent: "Tell me downsides of the top 3" or "Call #1 and #2 for me"...'
          className="flex-1 min-w-[220px] bg-transparent text-xs sm:text-sm font-medium text-[#26322E] placeholder:text-[#7A8A84] focus:outline-none"
        />

        <div className="flex items-center gap-2 ml-auto">
          <span
            title="Interactive Gemini neural voice simulation active — live PSTN telephony enables in Week 8"
            className="hidden lg:inline-flex items-center gap-1.5 rounded-full bg-[#FCF3E6] border border-[#ECD3B0] px-2.5 py-1 text-[11px] font-bold text-[#8D5218]"
          >
            Voice Preview
          </span>

          {snapshot.llmMode === "gemini-helium" && (
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-[#EAF4F0] border border-[#C3DFD5] px-3 py-1 text-[11px] font-extrabold text-[#2A6856]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#3D8B74]" />
              Gemini Live
            </span>
          )}

          {snapshot.chatHistory.length > 0 && (
            <button
              type="button"
              onClick={onToggleChatExpanded}
              className="inline-flex items-center gap-1 rounded-full bg-[#F0EFE8] hover:bg-[#E4E5DC] px-3 py-1.5 text-xs font-bold text-[#576660] transition"
            >
              <MessageSquare className="h-3.5 w-3.5 text-[#3D8B74]" />
              <span>{chatExpanded ? "Hide Chat" : "Chat"}</span>
              {chatExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          <button
            type="submit"
            disabled={!commandInput.trim() || chatBusy}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#3D8B74] hover:bg-[#327662] disabled:opacity-50 px-4 sm:px-5 py-2 text-xs sm:text-sm font-extrabold text-white transition"
          >
            {chatBusy ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Thinking...
              </>
            ) : (
              <>Ask / Call →</>
            )}
          </button>
        </div>
      </form>

      {/* Quick 1-Click Prompt Suggestions + Suburb Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFEFE7]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-[#7A8A84] mr-1 flex items-center gap-1">
            <Sparkles className="h-3 w-3 text-[#3D8B74]" />
            Try:
          </span>
          {suggestedCommands.map((cmd) => (
            <button
              key={cmd}
              type="button"
              disabled={chatBusy}
              onClick={() => onSendCommand(cmd)}
              className="rounded-full bg-[#EAF4F0] hover:bg-[#DCECE5] border border-[#C3DFD5] px-3 py-1 text-[11px] font-bold text-[#2A6856] transition"
            >
              {cmd}
            </button>
          ))}
        </div>

        {/* Compact Suburb Filter Pills */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => onChangeQuickSuburbFilter("ALL")}
            className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
              quickSuburbFilter === "ALL"
                ? "bg-[#26322E] text-white"
                : "bg-[#F0EFE8] text-[#576660] hover:bg-[#E4E5DC]"
            }`}
          >
            All ({poolCount})
          </button>
          {suburbCounts.slice(0, 4).map(([sub, cnt]) => (
            <button
              key={sub}
              type="button"
              onClick={() => onChangeQuickSuburbFilter(sub)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                quickSuburbFilter.toLowerCase() === sub.toLowerCase()
                  ? "bg-[#3D8B74] text-white"
                  : "bg-[#F0EFE8] text-[#576660] hover:bg-[#E4E5DC]"
              }`}
            >
              {sub} ({cnt})
            </button>
          ))}
          {snapshot.preferences.searchScope === "selected-suburbs" &&
            snapshot.preferences.preferredSuburbs.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={onResetAllMelbourne}
                className="inline-flex items-center gap-1 rounded-full bg-[#FCF3E6] border border-[#ECD3B0] px-2.5 py-1 text-[11px] font-bold text-[#8D5218]"
              >
                <Globe className="h-3 w-3" />
                All Melb
              </button>
            )}
        </div>
      </div>

      {/* Expandable Conversation Drawer */}
      {chatExpanded && (
        <div className="pt-3 border-t border-[#E3E5DC] space-y-3 max-h-[420px] overflow-y-auto pr-1">
          {snapshot.chatHistory.slice(-6).map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${
                m.role === "user" ? "items-end" : "items-start"
              }`}
            >
              <div
                className={`max-w-[95%] sm:max-w-[85%] rounded-2xl px-4 py-3 text-xs sm:text-[13px] leading-relaxed ${
                  m.role === "user"
                    ? "bg-[#3D8B74] text-white whitespace-pre-wrap"
                    : "bg-[#F7F6F0] border border-[#E3E5DC] text-[#26322E]"
                }`}
              >
                {m.role === "assistant"
                  ? renderAssistantMarkdown(m.text)
                  : m.text}

                {m.executedActions && m.executedActions.length > 0 && (
                  <div className="mt-2.5 pt-2.5 border-t border-[#E3E5DC] space-y-1">
                    {m.executedActions.map((act, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-1.5 text-[11px] font-bold text-[#2A6856] bg-[#EAF4F0] rounded-lg px-2.5 py-1"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{act}</span>
                      </div>
                    ))}
                  </div>
                )}

                {m.referencedPropertyIds &&
                  m.referencedPropertyIds.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.referencedPropertyIds.slice(0, 6).map((id) => {
                        const found = allKnownProperties.find(
                          (p) => p.id === id
                        );
                        if (!found) return null;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => onSelectProperty(id)}
                            className="rounded-full bg-white hover:bg-[#EAF4F0] border border-[#D5D8CE] px-2.5 py-0.5 text-[11px] font-bold text-[#2A6856] transition"
                          >
                            #{found.priorityRank} {found.title.slice(0, 22)}…
                          </button>
                        );
                      })}
                    </div>
                  )}
              </div>
            </div>
          ))}

          {chatBusy && (
            <div className="flex items-center gap-2 text-xs font-bold text-[#3D8B74] px-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Your AI Voice &amp; Research Agent is analyzing...
            </div>
          )}
          <div ref={chatEndRef} />
        </div>
      )}
    </section>
  );
}
