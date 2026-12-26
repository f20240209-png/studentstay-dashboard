# Homivo — Personal AI Voice Accommodation Agent (Melbourne Prototype)

Homivo is a **B2B2C AI Voice Accommodation Agent** for students and renters looking for accommodation in Melbourne. Renters use Homivo **100% free** (with zero payment/card details required), while accommodation portals (`realestate.com.au`, `Domain`, `Flatmates`) and PBSA operators (`Scape`, `UniLodge`, `Iglu`) monetize through transparent **Sponsored / Featured Partner** placements and pre-qualified leads.

## Core End-to-End Prototype Flow

1. **Weighted Onboarding (Done Once):**
   * Enter basic contact details (Name, Email, Personal Phone — **no payment card**) and receive a dedicated **AI Voice Agent Phone Number (`+61 3 ....`)** that shields your personal mobile from agency spam.
   * Set your Melbourne campus/suburbs, weekly budget, move-in dates, and **custom priority weights** (Budget vs. Campus Commute vs. Bills Included vs. Room/Ensuite vs. Lease Flexibility).
2. **125+ Listings → Filtered Top 15 With 5-Star Ratings (`★`):**
   * Filters 125+ realistic Melbourne listings across major portals down to your **Top 15 prioritized matches**, ranked `#1` to `#15` with a weighted **Star Rating (`4.9 ★`)**, PTV commute time, and B2B `Sponsored Partner` badges.
3. **Autonomous Master Agent (Single Command, Zero Micro-Approvals):**
   * Give a single natural command—e.g. *"Inquire on the top 10 properties"*—and the Master Agent auto-submits your profile using the AI Agent's phone number and executes the voice inquiries without nagging popups.
4. **Live Two-Way Voice Agent & Clean Property Reports:**
   * Click **Live Call** on any card to speak live with the AI Voice Agent over your laptop/phone microphone & speakers (**\$0 WebRTC / Speech Engine**) in 3 modes: **Outbound AI Enquiry**, **Inbound Agency Callback**, or **Polite Rejection Call**.
   * Produces a clean, report-first **Executive Property Report** (verified weekly cost, PCM-to-weekly math, Victorian Tenancy & Scam Shield alerts, pros/watchouts), keeping raw transcripts neatly tucked in an optional secondary tab.
5. **No-Awkwardness Bulk Rejection Calls:**
   * Shortlist your top 2–3 properties out of 10 and tell the Master Agent: *"Cancel the other 7 properties"* — the AI Voice Agent calls those 7 agencies to politely withdraw your interest and stop follow-up calls.

---

## Run Locally (\$0 Zero-Config Setup)

```bash
npm install
npm run dev
```

Open **http://localhost:3000**.

The prototype works **100% out of the box with zero API keys** using its built-in deterministic Master Agent, Web Speech voice engine, and local session store.

### Optional Cloud Upgrades (All Free Tiers — \$0.00)

Copy `.env.example` to `.env.local` if you want to connect:
* `GEMINI_API_KEY` — Free key from [Google AI Studio](https://aistudio.google.com/apikey); upgrades the Master Agent and Live Voice dialogue to **Gemini Helium (`@google/genai`)**.
* `NEXT_PUBLIC_SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` — Free [Supabase](https://supabase.com) Postgres persistence (run `supabase/schema.sql` in Supabase SQL Editor).

## Verification

```bash
npm run typecheck
npm test
npm run build
```

## Deploy Free to Vercel in 60 Seconds

1. Push this repository to GitHub.
2. Import the repository on [Vercel](https://vercel.com/new) (Hobby Plan — **\$0**).
3. Click **Deploy** (optionally add `GEMINI_API_KEY` and Supabase env vars in Vercel Project Settings).
