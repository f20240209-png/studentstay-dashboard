import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Homivo · Your Personal AI Voice Housing Agent for Melbourne",
  description:
    "Skip the forms and awkward landlord calls. Homivo scores 120+ Melbourne rentals by True Weekly Living Cost and calls agencies on your private +61 3 AI Voice Line.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F7F6F0] text-[#26322E] antialiased">
        {children}
      </body>
    </html>
  );
}
