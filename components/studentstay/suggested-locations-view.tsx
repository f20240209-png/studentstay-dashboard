"use client";

import { useState } from "react";
import {
  ArrowRight,
  Check,
  Compass,
  Globe,
  GraduationCap,
  MapPin,
  ShoppingBag,
  TramFront,
  Trees,
} from "lucide-react";
import {
  MELBOURNE_CAMPUSES,
  type SearchPreferences,
  type SuburbRecommendation,
} from "@/lib/types";

const SUBURB_PHOTOS: Record<string, string> = {
  Southbank:
    "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=80",
  "Melbourne CBD":
    "https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=900&q=80",
  Carlton:
    "https://images.unsplash.com/photo-1493809842364-78817add7ffb?auto=format&fit=crop&w=900&q=80",
  Parkville:
    "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=900&q=80",
  "North Melbourne":
    "https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&w=900&q=80",
  Brunswick:
    "https://images.unsplash.com/photo-1484154218962-a197022b5858?auto=format&fit=crop&w=900&q=80",
};

const DEFAULT_SUBURB_PHOTO =
  "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=900&q=80";

type Props = {
  recommendations: SuburbRecommendation[];
  preferences: SearchPreferences;
  totalCatalogSize: number;
  studentName?: string;
  busy: boolean;
  onApplySelection: (payload: {
    preferredSuburbs: string[];
    searchScope: "selected-suburbs" | "all-melbourne";
  }) => Promise<void>;
};

export default function SuggestedLocationsView({
  recommendations,
  preferences,
  totalCatalogSize,
  studentName,
  busy,
  onApplySelection,
}: Props) {
  const defaultSelected =
    preferences.preferredSuburbs.length > 0
      ? preferences.preferredSuburbs
      : recommendations.slice(0, 2).map((r) => r.suburb);

  const [selected, setSelected] = useState<string[]>(defaultSelected);

  const campusName =
    MELBOURNE_CAMPUSES.find((c) => c.id === preferences.campus)?.shortName ??
    "your campus";
  const firstName = studentName?.trim().split(" ")[0];
  const isGroup =
    preferences.searchMode === "group" && (preferences.groupSize ?? 1) > 1;

  function toggleSuburb(suburb: string) {
    setSelected((prev) =>
      prev.includes(suburb)
        ? prev.filter((s) => s !== suburb)
        : [...prev, suburb]
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 sm:py-10 space-y-7">
      {/* Light Homely Header (Zero Dark Green / Navy!) */}
      <div className="rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-5 shadow-2xs">
        <div className="max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF4F0] border border-[#C3DFD5] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wide text-[#2A6856]">
            <Compass className="h-3.5 w-3.5" />
            TAILORED TO {campusName.toUpperCase()} &amp; $
            {preferences.maxWeeklyBudget}/WK BUDGET
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#26322E]">
            Where Should You Live in Melbourne
            {firstName ? `, ${firstName}` : ""}?
          </h1>
          <p className="text-xs sm:text-sm text-[#576660] leading-relaxed">
            Pick <strong>1, 2, or more homely neighbourhoods</strong> below
            based on campus commute, Coles/Woolworths groceries, Yarra River
            &amp; park access{isGroup ? ` (for ${preferences.groupSize} friends sharing)` : ""}—or search all of Melbourne in one click.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void onApplySelection({
                preferredSuburbs: [],
                searchScope: "all-melbourne",
              })
            }
            className="inline-flex items-center gap-2 rounded-2xl bg-[#F2F1EA] hover:bg-[#E6E5DC] border border-[#D5D8CE] px-4 py-3 text-xs sm:text-sm font-bold text-[#26322E] transition"
          >
            <Globe className="h-4 w-4 text-[#3D8B74]" />
            Search All Melbourne ({totalCatalogSize})
          </button>

          <button
            type="button"
            disabled={busy || selected.length === 0}
            onClick={() =>
              void onApplySelection({
                preferredSuburbs: selected,
                searchScope: "selected-suburbs",
              })
            }
            className="inline-flex items-center gap-2 rounded-2xl bg-[#3D8B74] hover:bg-[#327662] disabled:opacity-50 px-5 py-3 text-xs sm:text-sm font-extrabold text-white shadow-sm transition"
          >
            Show Matches in {selected.length}{" "}
            {selected.length === 1 ? "Suburb" : "Selected Suburbs"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Selected Pills Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FCFBF8] border border-[#E3E5DC] px-5 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-[#576660]">
            Selected Suburbs ({selected.length}):
          </span>
          {selected.length === 0 ? (
            <span className="text-[#7A8A84] italic">
              Click any neighbourhood card below to include it
            </span>
          ) : (
            selected.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => toggleSuburb(s)}
                className="inline-flex items-center gap-1 rounded-full bg-[#3D8B74] text-white px-3 py-1 font-bold hover:bg-[#327662] transition"
              >
                <Check className="h-3 w-3" />
                {s}
              </button>
            ))
          )}
        </div>

        <div className="flex items-center gap-3 text-xs font-bold">
          <button
            type="button"
            onClick={() =>
              setSelected(recommendations.slice(0, 3).map((r) => r.suburb))
            }
            className="text-[#3D8B74] hover:underline"
          >
            Pick Top 3
          </button>
          <button
            type="button"
            onClick={() => setSelected([])}
            className="text-[#6E7E78] hover:underline"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Photo-Rich Homely Neighbourhood Cards */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {recommendations.map((rec) => {
          const isSelected = selected.includes(rec.suburb);
          const photo = SUBURB_PHOTOS[rec.suburb] ?? DEFAULT_SUBURB_PHOTO;

          return (
            <div
              key={rec.suburb}
              onClick={() => toggleSuburb(rec.suburb)}
              className={`rounded-3xl bg-[#FCFBF8] border overflow-hidden cursor-pointer transition flex flex-col justify-between ${
                isSelected
                  ? "border-[#3D8B74] ring-2 ring-[#3D8B74]/20 shadow-md"
                  : "border-[#E3E5DC] hover:border-[#9CCAB9] hover:shadow-sm"
              }`}
            >
              <div>
                <div className="relative h-44 bg-[#EFEFE7] overflow-hidden">
                  <img
                    src={photo}
                    alt={rec.suburb}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-3 left-3">
                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-extrabold shadow-2xs ${
                        isSelected
                          ? "bg-[#3D8B74] text-white"
                          : "bg-[#FCFBF8]/95 text-[#26322E]"
                      }`}
                    >
                      {rec.fitScore}% Suburb Match ·{" "}
                      {isSelected ? "✓ Selected" : "+ Click to Add"}
                    </span>
                  </div>
                </div>

                <div className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold text-[#26322E] flex items-center gap-1.5">
                      <MapPin className="h-4 w-4 text-[#3D8B74] shrink-0" />
                      {rec.suburb}
                      <span className="text-xs font-semibold text-[#7A8A84]">
                        · VIC {rec.postcode}
                      </span>
                    </h2>
                    <span className="rounded-full bg-[#EAF4F0] px-2.5 py-0.5 text-[11px] font-bold text-[#2A6856]">
                      {rec.budgetFitLabel}
                    </span>
                  </div>

                  <div className="text-xs font-extrabold text-[#3D8B74]">
                    Typical Weekly Rent:{" "}
                    {isGroup
                      ? rec.typicalWeeklyRentGroupPerPerson
                      : rec.typicalWeeklyRentSolo}
                  </div>

                  <div className="space-y-2 pt-1 text-xs text-[#576660]">
                    {rec.nearbyHighlights.map((h) => {
                      const Icon =
                        h.category === "Campus"
                          ? GraduationCap
                          : h.category === "Groceries"
                            ? ShoppingBag
                            : h.category === "Lifestyle"
                              ? Trees
                              : TramFront;
                      return (
                        <div
                          key={h.category}
                          className="flex items-start gap-2 leading-snug"
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#3D8B74]" />
                          <span>{h.text}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-[#EFEFE7] flex items-center justify-between text-xs">
                <span className="text-[#6E7E78] font-medium">
                  {rec.matchingListingsCount > 0
                    ? `${rec.matchingListingsCount} matching stays ready`
                    : "Melbourne stays nearby"}
                </span>
                <span
                  className={`font-extrabold ${
                    isSelected ? "text-[#3D8B74]" : "text-[#6E7E78]"
                  }`}
                >
                  {isSelected ? "Included ✓" : "+ Add Suburb"}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
