"use client";

import { useState } from "react";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  GraduationCap,
  MapPin,
  Mic,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Star,
  User,
  Users,
  Wallet,
} from "lucide-react";
import { normalizeWeights } from "@/lib/scoring";
import {
  MELBOURNE_CAMPUSES,
  type PreferenceWeights,
  type SearchPreferences,
  type StudentGender,
  type UserProfile,
} from "@/lib/types";

const OPTIONAL_SUBURBS = [
  "Southbank",
  "Melbourne CBD",
  "Carlton",
  "Parkville",
  "North Melbourne",
  "Brunswick",
  "Caulfield",
  "Clayton",
  "Hawthorn",
];

const GENDERS: StudentGender[] = [
  "Male",
  "Female",
  "Non-binary",
  "Prefer not to say",
];

type Props = {
  initialProfile: UserProfile;
  initialPreferences: SearchPreferences;
  totalCatalogSize: number;
  busy: boolean;
  isEditingExisting?: boolean;
  onCancelEdit?: () => void;
  onResetProfile?: () => Promise<void>;
  onComplete: (payload: {
    profile: {
      name: string;
      gender: StudentGender;
      age: number | null;
      email: string;
      personalPhone: string;
    };
    preferences: SearchPreferences;
  }) => Promise<void>;
};

export default function OnboardingWizard({
  initialProfile,
  initialPreferences,
  totalCatalogSize,
  busy,
  isEditingExisting = false,
  onCancelEdit,
  onResetProfile,
  onComplete,
}: Props) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState(initialProfile.name || "");
  const [gender, setGender] = useState<StudentGender>(
    initialProfile.gender || "Prefer not to say"
  );
  const [age, setAge] = useState<string>(
    initialProfile.age ? String(initialProfile.age) : "21"
  );
  const [email, setEmail] = useState(initialProfile.email || "");
  const [personalPhone, setPersonalPhone] = useState(
    initialProfile.personalPhone || ""
  );
  const [prefs, setPrefs] = useState<SearchPreferences>(initialPreferences);

  const normalized = normalizeWeights(prefs.weights);

  function applyQuickInvestorDemo(mode: "solo" | "group4" = "solo") {
    setName("Anup Raj");
    setGender("Male");
    setAge("21");
    setEmail("anup.raj@student.rmit.edu.au");
    setPersonalPhone("+61 421 650 890");
    if (mode === "group4") {
      setPrefs({
        searchMode: "group",
        groupSize: 4,
        searchScope: "all-melbourne",
        campus: "rmit-city",
        preferredSuburbs: [],
        maxWeeklyBudget: 340,
        preferredMoveIn: "2027-02-01",
        latestMoveIn: "2027-02-15",
        minLeaseWeeks: 26,
        maxLeaseWeeks: 52,
        roomType: "Entire apartment / flat",
        privateBathroom: "Any",
        furnished: false,
        billsIncluded: "Preferred",
        weights: {
          budget: 35,
          location: 30,
          bills: 15,
          roomAndBath: 12,
          lease: 8,
        },
      });
    } else {
      setPrefs({
        searchMode: "solo",
        groupSize: 1,
        searchScope: "all-melbourne",
        campus: "rmit-city",
        preferredSuburbs: [],
        maxWeeklyBudget: 450,
        preferredMoveIn: "2027-02-01",
        latestMoveIn: "2027-02-15",
        minLeaseWeeks: 26,
        maxLeaseWeeks: 52,
        roomType: "Any",
        privateBathroom: "Preferred",
        furnished: false,
        billsIncluded: "Preferred",
        weights: {
          budget: 35,
          location: 30,
          bills: 15,
          roomAndBath: 12,
          lease: 8,
        },
      });
    }
    setStep(3);
  }

  function toggleSuburb(suburb: string) {
    setPrefs((prev) => {
      const exists = prev.preferredSuburbs.includes(suburb);
      const next = exists
        ? prev.preferredSuburbs.filter((s) => s !== suburb)
        : [...prev.preferredSuburbs, suburb];
      return {
        ...prev,
        preferredSuburbs: next,
        searchScope: next.length > 0 ? "selected-suburbs" : "all-melbourne",
      };
    });
  }

  function applyWeightPreset(
    preset: "balanced" | "budget" | "campus" | "comfort"
  ) {
    const map: Record<typeof preset, PreferenceWeights> = {
      balanced: {
        budget: 35,
        location: 25,
        bills: 15,
        roomAndBath: 15,
        lease: 10,
      },
      budget: {
        budget: 55,
        location: 15,
        bills: 15,
        roomAndBath: 8,
        lease: 7,
      },
      campus: {
        budget: 20,
        location: 50,
        bills: 10,
        roomAndBath: 10,
        lease: 10,
      },
      comfort: {
        budget: 20,
        location: 20,
        bills: 25,
        roomAndBath: 25,
        lease: 10,
      },
    };
    setPrefs((prev) => ({ ...prev, weights: map[preset] }));
  }

  function updateWeight(key: keyof PreferenceWeights, val: number) {
    setPrefs((prev) => ({
      ...prev,
      weights: {
        ...prev.weights,
        [key]: val,
      },
    }));
  }

  async function submit() {
    const parsedAge = Number(age);
    await onComplete({
      profile: {
        name: name.trim() || "Anup Raj",
        gender,
        age: Number.isFinite(parsedAge) && parsedAge >= 16 ? parsedAge : 21,
        email: email.trim() || "anup.raj@student.rmit.edu.au",
        personalPhone: personalPhone.trim() || "+61 421 650 890",
      },
      preferences: prefs,
    });
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 sm:py-12">
      <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* LEFT HOMELY STORY PANEL — Dedicated Catchphrase #4 ONLY */}
        <div className="lg:col-span-5 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#EAF4F0] border border-[#C3DFD5] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wide text-[#2A6856]">
            <span>
              {isEditingExisting
                ? "UPDATE YOUR STUDENT PROFILE"
                : `CREATE FREE PROFILE · STEP ${step} OF 3`}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#26322E] leading-[1.15] tracking-tight">
            House Hunting Without{" "}
            <span className="text-[#3D8B74]">the Phone Anxiety.</span>
          </h1>

          <p className="text-sm sm:text-base text-[#576660] leading-relaxed">
            Give us your preferences once. We&apos;ll assign your private{" "}
            <strong className="text-[#26322E]">+61 3 AI Voice Agent</strong>{" "}
            number so real estate agents never spam your personal phone—and you
            can jump back to the <strong>Home</strong> page or{" "}
            <strong>Suburb Guide</strong> anytime in the top menu.
          </p>

          {/* Cozy Sunlit Room Photo */}
          <div className="rounded-3xl overflow-hidden border border-[#E3E5DC] bg-[#EFEFE7] aspect-[16/10] shadow-2xs">
            <img
              src="https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1000&q=80"
              alt="Cozy sunlit Melbourne student room"
              loading="eager"
              className="w-full h-full object-cover"
            />
          </div>

          {/* Reserved AI Voice Number Card (Light Mint-Sage — No Dark Green!) */}
          <div className="rounded-2xl bg-[#EAF4F0] border border-[#C3DFD5] p-4 flex items-center gap-3.5">
            <div className="h-10 w-10 rounded-xl bg-[#3D8B74] text-white flex items-center justify-center shrink-0">
              <Mic className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#2A6856]">
                Reserved For You · 100% Free
              </div>
              <div className="text-sm font-extrabold text-[#26322E]">
                {initialProfile.aiAgentPhone} · Takes &amp; places landlord calls
              </div>
            </div>
          </div>

          {/* Quick Demo Fill / Reset Helpers */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => applyQuickInvestorDemo("solo")}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#FCFBF8] hover:bg-[#EFEFE7] border border-[#D5D8CE] px-3.5 py-1.5 text-xs font-bold text-[#26322E] transition"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#3D8B74]" />
              Quick Fill (Solo Student)
            </button>
            <button
              type="button"
              onClick={() => applyQuickInvestorDemo("group4")}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#FCFBF8] hover:bg-[#EFEFE7] border border-[#D5D8CE] px-3.5 py-1.5 text-xs font-bold text-[#26322E] transition"
            >
              <Users className="h-3.5 w-3.5 text-[#3D8B74]" />
              Quick Fill (4 Friends Sharing)
            </button>
            {isEditingExisting && onResetProfile && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onResetProfile()}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#6E7E78] hover:text-[#26322E] transition"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demo Workspace
              </button>
            )}
          </div>
        </div>

        {/* RIGHT CLEAN REGISTRATION & PREFERENCES CARD */}
        <div className="lg:col-span-7 rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-6 sm:p-8 shadow-sm space-y-6">
          {/* Step Progress Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#EFEFE7]">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { n: 1 as const, label: "1. Account & Contact" },
                { n: 2 as const, label: "2. Campus, Group & Budget" },
                { n: 3 as const, label: "3. Priority Weights" },
              ].map((item) => (
                <button
                  key={item.n}
                  type="button"
                  onClick={() => setStep(item.n)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    step === item.n
                      ? "bg-[#3D8B74] text-white shadow-2xs"
                      : "bg-[#F0EFE8] text-[#576660] hover:bg-[#E4E5DC]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2A6856] bg-[#EAF4F0] px-2.5 py-1 rounded-full">
              <ShieldCheck className="h-3.5 w-3.5" />
              No Card Needed
            </span>
          </div>

          {/* STEP 1: ACCOUNT, CONTACT & COLLEGE */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#26322E]">
                  {isEditingExisting
                    ? "Your Profile & Melbourne Campus / Hub"
                    : "Create Your Free Homivo Account"}
                </h2>
                <p className="text-xs sm:text-sm text-[#576660] mt-1">
                  Enter your details once—your AI fills enquiry forms and
                  protects your personal number.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-bold text-[#576660] mb-1.5">
                    <User className="inline h-3.5 w-3.5 mr-1 text-[#3D8B74]" />
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Anup Raj"
                    className="w-full rounded-xl border border-[#D5D8CE] bg-[#F7F6F0] px-3.5 py-2.5 text-sm text-[#26322E] focus:border-[#3D8B74] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#576660] mb-1.5">
                    Age
                  </label>
                  <input
                    type="number"
                    min={16}
                    max={65}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="21"
                    className="w-full rounded-xl border border-[#D5D8CE] bg-[#F7F6F0] px-3.5 py-2.5 text-sm text-[#26322E] focus:border-[#3D8B74] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-bold text-[#576660] mb-1.5">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as StudentGender)}
                    className="w-full rounded-xl border border-[#D5D8CE] bg-[#F7F6F0] px-3.5 py-2.5 text-sm text-[#26322E] focus:border-[#3D8B74] focus:bg-white focus:outline-none"
                  >
                    {GENDERS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-6">
                  <label className="block text-xs font-bold text-[#576660] mb-1.5">
                    Student / Personal Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="anup@student.rmit.edu.au"
                    className="w-full rounded-xl border border-[#D5D8CE] bg-[#F7F6F0] px-3.5 py-2.5 text-sm text-[#26322E] focus:border-[#3D8B74] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className="block text-xs font-bold text-[#576660] mb-1.5">
                    Personal Mobile (Kept Private)
                  </label>
                  <input
                    type="tel"
                    value={personalPhone}
                    onChange={(e) => setPersonalPhone(e.target.value)}
                    placeholder="+61 421 650 890"
                    className="w-full rounded-xl border border-[#D5D8CE] bg-[#F7F6F0] px-3.5 py-2.5 text-sm text-[#26322E] focus:border-[#3D8B74] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-12">
                  <label className="block text-xs font-bold text-[#576660] mb-2">
                    <GraduationCap className="inline h-4 w-4 mr-1 text-[#3D8B74]" />
                    Your Melbourne University / Campus
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {MELBOURNE_CAMPUSES.map((c) => {
                      const active = prefs.campus === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            setPrefs((prev) => ({ ...prev, campus: c.id }))
                          }
                          className={`rounded-xl border px-3 py-2.5 text-left transition ${
                            active
                              ? "border-[#3D8B74] bg-[#EAF4F0] ring-2 ring-[#3D8B74]/20"
                              : "border-[#E3E5DC] hover:border-[#9CCAB9] bg-white"
                          }`}
                        >
                          <div className="text-xs font-extrabold text-[#26322E]">
                            {c.shortName}
                          </div>
                          <div className="text-[11px] text-[#6E7E78] truncate">
                            {c.suburb}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                {onCancelEdit ? (
                  <button
                    type="button"
                    onClick={onCancelEdit}
                    className="rounded-xl border border-[#D5D8CE] px-4 py-2.5 text-xs font-bold text-[#576660] hover:bg-[#EFEFE7]"
                  >
                    Cancel
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#3D8B74] hover:bg-[#327662] px-6 py-3 text-sm font-extrabold text-white shadow-2xs transition"
                >
                  Next: Group, Budget &amp; Dates
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: SOLO/GROUP, BUDGET, DATES & OPTIONAL SUBURBS */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#26322E]">
                  Who&apos;s moving in, and what&apos;s your budget?
                </h2>
                <p className="text-xs sm:text-sm text-[#576660] mt-1">
                  Moving solo or sharing with friends? We divide group apartment
                  rents per person automatically across {totalCatalogSize}+
                  listings.
                </p>
              </div>

              {/* Solo vs Group Split */}
              <div className="rounded-2xl border border-[#C3DFD5] bg-[#EAF4F0]/60 p-4 space-y-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setPrefs((prev) => ({
                        ...prev,
                        searchMode: "solo",
                        groupSize: 1,
                        roomType:
                          prev.roomType === "Entire apartment / flat"
                            ? "Any"
                            : prev.roomType,
                      }))
                    }
                    className={`rounded-xl border p-3.5 text-left transition ${
                      prefs.searchMode !== "group"
                        ? "border-[#3D8B74] bg-white ring-2 ring-[#3D8B74]/20"
                        : "border-[#D5D8CE] bg-white/80 hover:border-[#9CCAB9]"
                    }`}
                  >
                    <div className="text-sm font-extrabold text-[#26322E]">
                      Just for Myself (Solo)
                    </div>
                    <div className="text-xs text-[#6E7E78] mt-0.5">
                      Private rooms, studios &amp; 1-bed student stays
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setPrefs((prev) => ({
                        ...prev,
                        searchMode: "group",
                        groupSize: prev.groupSize >= 2 ? prev.groupSize : 4,
                        maxWeeklyBudget:
                          prev.searchMode !== "group" &&
                          prev.maxWeeklyBudget > 400
                            ? 340
                            : prev.maxWeeklyBudget,
                        roomType: "Entire apartment / flat",
                      }))
                    }
                    className={`rounded-xl border p-3.5 text-left transition ${
                      prefs.searchMode === "group"
                        ? "border-[#3D8B74] bg-white ring-2 ring-[#3D8B74]/20"
                        : "border-[#D5D8CE] bg-white/80 hover:border-[#9CCAB9]"
                    }`}
                  >
                    <div className="text-sm font-extrabold text-[#26322E] flex items-center gap-1.5">
                      <Users className="h-4 w-4 text-[#3D8B74]" />
                      Sharing With Friends (Split Rent)
                    </div>
                    <div className="text-xs text-[#6E7E78] mt-0.5">
                      Whole flats &amp; houses — e.g. $1,120/wk ÷ 4 = $280/wk
                      each
                    </div>
                  </button>
                </div>

                {prefs.searchMode === "group" && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#C3DFD5]">
                    <span className="text-xs font-extrabold text-[#2A6856]">
                      How many people sharing?
                    </span>
                    <div className="flex items-center gap-2">
                      {[2, 3, 4, 5].map((count) => (
                        <button
                          key={count}
                          type="button"
                          onClick={() =>
                            setPrefs((prev) => ({
                              ...prev,
                              searchMode: "group",
                              groupSize: count,
                              roomType: "Entire apartment / flat",
                            }))
                          }
                          className={`rounded-xl px-3.5 py-1.5 text-xs font-bold border transition ${
                            prefs.groupSize === count
                              ? "bg-[#3D8B74] text-white border-[#3D8B74]"
                              : "bg-white text-[#26322E] border-[#D5D8CE] hover:border-[#3D8B74]"
                          }`}
                        >
                          {count} People
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-[#576660] mb-1.5">
                    <Wallet className="inline h-3.5 w-3.5 mr-1 text-[#3D8B74]" />
                    {prefs.searchMode === "group"
                      ? `Weekly Budget Per Person (÷ ${prefs.groupSize})`
                      : "Max Weekly Budget (AUD)"}
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={200}
                      max={750}
                      step={5}
                      value={prefs.maxWeeklyBudget}
                      onChange={(e) =>
                        setPrefs({
                          ...prefs,
                          maxWeeklyBudget: Number(e.target.value),
                        })
                      }
                      className="flex-1 accent-[#3D8B74]"
                    />
                    <span className="w-24 text-right font-extrabold text-[#26322E] text-base">
                      ${prefs.maxWeeklyBudget}
                      {prefs.searchMode === "group" ? " ea" : "/wk"}
                    </span>
                  </div>
                  {prefs.searchMode === "group" && (
                    <div className="text-[11px] font-bold text-[#3D8B74] mt-1">
                      Combined flat budget: up to $
                      {prefs.maxWeeklyBudget * prefs.groupSize}/wk total
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#576660] mb-1.5">
                    <Calendar className="inline h-3.5 w-3.5 mr-1 text-[#3D8B74]" />
                    Target Move-In Window
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={prefs.preferredMoveIn}
                      onChange={(e) =>
                        setPrefs({ ...prefs, preferredMoveIn: e.target.value })
                      }
                      className="rounded-xl border border-[#D5D8CE] bg-[#F7F6F0] px-2.5 py-2 text-xs sm:text-sm text-[#26322E]"
                    />
                    <input
                      type="date"
                      value={prefs.latestMoveIn}
                      min={prefs.preferredMoveIn}
                      onChange={(e) =>
                        setPrefs({ ...prefs, latestMoveIn: e.target.value })
                      }
                      className="rounded-xl border border-[#D5D8CE] bg-[#F7F6F0] px-2.5 py-2 text-xs sm:text-sm text-[#26322E]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#576660] mb-1.5">
                    Room Type &amp; Bathroom
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={prefs.roomType}
                      onChange={(e) =>
                        setPrefs({
                          ...prefs,
                          roomType: e.target.value as SearchPreferences["roomType"],
                        })
                      }
                      className="rounded-xl border border-[#D5D8CE] bg-[#F7F6F0] px-2.5 py-2 text-xs sm:text-sm text-[#26322E]"
                    >
                      <option value="Any">Any Private / Studio</option>
                      <option value="Private bedroom">Private bedroom</option>
                      <option value="Studio">Studio / 1-Bed</option>
                      <option value="Shared bedroom">Shared bedroom</option>
                      <option value="Entire apartment / flat">
                        Entire apartment / flat
                      </option>
                    </select>
                    <select
                      value={prefs.privateBathroom}
                      onChange={(e) =>
                        setPrefs({
                          ...prefs,
                          privateBathroom:
                            e.target.value as SearchPreferences["privateBathroom"],
                        })
                      }
                      className="rounded-xl border border-[#D5D8CE] bg-[#F7F6F0] px-2.5 py-2 text-xs sm:text-sm text-[#26322E]"
                    >
                      <option value="Preferred">Ensuite preferred</option>
                      <option value="Required">Ensuite required</option>
                      <option value="Any">Shared bath OK</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#576660] mb-1.5">
                    Bills &amp; Minimum Stay
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={prefs.billsIncluded}
                      onChange={(e) =>
                        setPrefs({
                          ...prefs,
                          billsIncluded:
                            e.target.value as SearchPreferences["billsIncluded"],
                        })
                      }
                      className="rounded-xl border border-[#D5D8CE] bg-[#F7F6F0] px-2.5 py-2 text-xs sm:text-sm text-[#26322E]"
                    >
                      <option value="Preferred">Bills incl. preferred</option>
                      <option value="Required">Bills incl. required</option>
                      <option value="Any">Any bills setup</option>
                    </select>
                    <select
                      value={prefs.minLeaseWeeks}
                      onChange={(e) =>
                        setPrefs({
                          ...prefs,
                          minLeaseWeeks: Number(e.target.value),
                        })
                      }
                      className="rounded-xl border border-[#D5D8CE] bg-[#F7F6F0] px-2.5 py-2 text-xs sm:text-sm text-[#26322E]"
                    >
                      <option value={8}>Flexible (4–12+ wks)</option>
                      <option value={26}>1 Semester (26 wks)</option>
                      <option value={52}>Full Year (52 wks)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Optional Suburb Pre-Selection */}
              <div className="rounded-2xl border border-[#E3E5DC] bg-[#F7F6F0] p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#26322E] flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#3D8B74]" />
                    Preferred Melbourne Suburbs
                    <span className="rounded-md bg-[#E6E8DF] px-2 py-0.5 text-[10px] font-bold text-[#576660]">
                      OPTIONAL
                    </span>
                  </span>
                  {prefs.preferredSuburbs.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPrefs((p) => ({
                          ...p,
                          preferredSuburbs: [],
                          searchScope: "all-melbourne",
                        }))
                      }
                      className="text-xs font-bold text-[#3D8B74] hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <p className="text-xs text-[#6E7E78]">
                  Not sure yet? Leave blank—our Melbourne Suburb Guide recommends
                  the best neighbourhoods next!
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {OPTIONAL_SUBURBS.map((sub) => {
                    const active = prefs.preferredSuburbs.includes(sub);
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => toggleSuburb(sub)}
                        className={`rounded-full px-3 py-1 text-xs font-bold border transition ${
                          active
                            ? "bg-[#3D8B74] text-white border-[#3D8B74]"
                            : "bg-white text-[#576660] border-[#D5D8CE] hover:border-[#3D8B74]"
                        }`}
                      >
                        {active ? `✓ ${sub}` : sub}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rounded-xl border border-[#D5D8CE] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#576660] hover:bg-[#EFEFE7]"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#3D8B74] hover:bg-[#327662] px-6 py-3 text-sm font-extrabold text-white shadow-2xs transition"
                >
                  Next: Priority Weights
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: PRIORITY WEIGHTS */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[#26322E] flex items-center gap-2">
                    <Sliders className="h-5 w-5 text-[#3D8B74]" />
                    What matters most to you?
                  </h2>
                  <p className="text-xs sm:text-sm text-[#576660] mt-1">
                    Set your priority weights so every listing shows an honest{" "}
                    <strong>★ Fit Rating</strong> and downsides.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FCF3E6] border border-[#ECD3B0] px-3 py-1 text-xs font-extrabold text-[#8D5218]">
                  <Star className="h-3.5 w-3.5 fill-[#D98A3C] text-[#D98A3C]" />
                  Custom ★ Scoring
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#6E7E78]">
                  1-Click Presets:
                </span>
                {(
                  [
                    ["balanced", "Balanced Student"],
                    ["budget", "Lowest Cost First"],
                    ["campus", "Closest to Campus"],
                    ["comfort", "Bills & Ensuite Comfort"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => applyWeightPreset(id)}
                    className="rounded-full border border-[#D5D8CE] bg-white hover:border-[#3D8B74] hover:text-[#2A6856] px-3 py-1 text-xs font-bold text-[#26322E] transition"
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-4 rounded-2xl border border-[#E3E5DC] bg-[#F7F6F0] p-5">
                {(
                  [
                    {
                      key: "budget" as const,
                      title: "Weekly Budget & Value",
                      hint: "Higher score for stays comfortably below your cap",
                    },
                    {
                      key: "location" as const,
                      title: "Campus Commute & Neighbourhood",
                      hint: "Higher score for short walk/tram, Coles & parks",
                    },
                    {
                      key: "bills" as const,
                      title: "Utilities & Wi-Fi Included",
                      hint: "Higher score when electricity, water & Wi-Fi are bundled",
                    },
                    {
                      key: "roomAndBath" as const,
                      title: "Room Setup & Private Ensuite",
                      hint: "Higher score for private bathroom & furnishing",
                    },
                    {
                      key: "lease" as const,
                      title: "Move-In Date & Stay Flexibility",
                      hint: "Higher score for matching your exact semester dates",
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="grid sm:grid-cols-[240px_1fr_56px] items-center gap-3"
                  >
                    <div>
                      <div className="text-xs sm:text-sm font-extrabold text-[#26322E]">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-[#6E7E78]">
                        {item.hint}
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      step={5}
                      value={prefs.weights[item.key]}
                      onChange={(e) =>
                        updateWeight(item.key, Number(e.target.value))
                      }
                      className="w-full accent-[#3D8B74]"
                    />
                    <div className="text-right font-extrabold text-[#3D8B74] text-sm">
                      {Math.round(normalized[item.key])}%
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rounded-xl border border-[#D5D8CE] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#576660] hover:bg-[#EFEFE7]"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void submit()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#3D8B74] hover:bg-[#327662] disabled:opacity-60 px-6 py-3.5 text-sm font-extrabold text-white shadow-sm transition"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {busy
                    ? "Saving Your Profile..."
                    : isEditingExisting
                      ? "Save Profile & View Matches →"
                      : "Save Profile & See Suggested Suburbs →"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
