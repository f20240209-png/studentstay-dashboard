"use client";

import { useState } from "react";
import type { PortalSource } from "@/lib/types";

type Props = {
  open: boolean;
  aiAgentPhone: string;
  busy: boolean;
  onClose: () => void;
  onSubmit: (customListing: {
    title: string;
    suburb: string;
    weeklyRent: number;
    sourcePortal: PortalSource;
    agencyName: string;
    agencyPhone: string;
    roomType: "Private bedroom";
    billsIncluded: "UNKNOWN";
  }) => Promise<void>;
};

export default function ImportListingModal({
  open,
  aiAgentPhone,
  busy,
  onClose,
  onSubmit,
}: Props) {
  const [customTitle, setCustomTitle] = useState("");
  const [customSuburb, setCustomSuburb] = useState("Southbank");
  const [customRent, setCustomRent] = useState(415);
  const [customPortal, setCustomPortal] =
    useState<PortalSource>("Stay with KA");
  const [customAgency] = useState("Stay with KA Southbank");
  const [customPhone, setCustomPhone] = useState("03 9600 1100");

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-6 shadow-2xl space-y-4">
        <h3 className="text-lg font-extrabold text-[#26322E]">
          Add Any External Melbourne Property
        </h3>
        <p className="text-xs text-[#576660]">
          Paste details from any rental site and your AI Voice Agent will
          inquire using <strong>{aiAgentPhone}</strong>.
        </p>

        <div className="space-y-3 text-xs">
          <div>
            <label className="font-bold text-[#576660]">Property Title</label>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="e.g. 2BR Southbank Riverview Flat"
              className="mt-1 w-full rounded-xl border border-[#D5D8CE] bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="font-bold text-[#576660]">Suburb</label>
              <input
                type="text"
                value={customSuburb}
                onChange={(e) => setCustomSuburb(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D5D8CE] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="font-bold text-[#576660]">
                Weekly Rent (AUD)
              </label>
              <input
                type="number"
                value={customRent}
                onChange={(e) => setCustomRent(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-[#D5D8CE] bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="font-bold text-[#576660]">Portal</label>
              <select
                value={customPortal}
                onChange={(e) =>
                  setCustomPortal(e.target.value as PortalSource)
                }
                className="mt-1 w-full rounded-xl border border-[#D5D8CE] bg-white px-3 py-2 text-sm"
              >
                <option value="Stay with KA">Stay with KA</option>
                <option value="realestate.com.au">realestate.com.au</option>
                <option value="Domain">Domain</option>
                <option value="Flatmates.com.au">Flatmates.com.au</option>
                <option value="Scape Living">Scape Living</option>
                <option value="Iglu Melbourne">Iglu Melbourne</option>
              </select>
            </div>
            <div>
              <label className="font-bold text-[#576660]">Agency Phone</label>
              <input
                type="text"
                value={customPhone}
                onChange={(e) => setCustomPhone(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D5D8CE] bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#D5D8CE] px-4 py-2 text-xs font-bold text-[#576660]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              await onSubmit({
                title: customTitle || "Custom Melbourne Listing",
                suburb: customSuburb,
                weeklyRent: customRent,
                sourcePortal: customPortal,
                agencyName: customAgency,
                agencyPhone: customPhone,
                roomType: "Private bedroom",
                billsIncluded: "UNKNOWN",
              });
              setCustomTitle("");
              onClose();
            }}
            className="rounded-xl bg-[#3D8B74] hover:bg-[#327662] px-4 py-2 text-xs font-extrabold text-white"
          >
            Add &amp; Auto-Inquire
          </button>
        </div>
      </div>
    </div>
  );
}
