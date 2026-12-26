"use client";

type Props = {
  size?: "sm" | "md";
  showMelbourneBadge?: boolean;
};

export default function HomeyLogo({
  size = "md",
  showMelbourneBadge = false,
}: Props) {
  const boxClass = size === "sm" ? "h-8 w-8 rounded-xl" : "h-9 w-9 rounded-xl";
  const svgPx = size === "sm" ? 22 : 24;
  const textClass =
    size === "sm" ? "text-base sm:text-lg" : "text-lg sm:text-xl";

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`${boxClass} bg-[#3D8B74] flex items-center justify-center shrink-0 shadow-2xs`}
      >
        <svg
          width={svgPx}
          height={svgPx}
          viewBox="0 0 44 44"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M7 20.5L22 8.5L37 20.5V34C37 35.6569 35.6569 37 34 37H10C8.34315 37 7 35.6569 7 34V20.5Z"
            stroke="#FFFFFF"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <line
            x1="16"
            y1="24"
            x2="16"
            y2="30"
            stroke="#F6C992"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <line
            x1="22"
            y1="18"
            x2="22"
            y2="31"
            stroke="#FFFFFF"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <line
            x1="28"
            y1="22"
            x2="28"
            y2="30"
            stroke="#F6C992"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </svg>
      </span>

      <span className="inline-flex items-center gap-1.5">
        <span
          className={`${textClass} font-extrabold tracking-tight leading-none text-[#26322E]`}
        >
          homivo<span className="text-[#3D8B74]">.ai</span>
        </span>
        {showMelbourneBadge && (
          <span className="hidden 2xl:inline-block rounded-md bg-[#EAF4F0] border border-[#C3DFD5] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#2A6856]">
            Melbourne
          </span>
        )}
      </span>
    </span>
  );
}
