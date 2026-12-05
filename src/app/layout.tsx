import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";

// Brand fonts (Plus Jakarta Sans, Playfair Display) are loaded from Google Fonts with a normal <link>
// (like the Welcome Page). next/font/google was removed because the Vercel build failed on it.
// The two CSS variables below keep globals.css (--font-brand / --font-display) working.
const FONT_LINK =
  "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800" +
  "&family=Playfair+Display:wght@700;800&display=swap";

export const metadata: Metadata = {
  title: {
    default: "TSC-smstz — School Management System",
    template: "%s | TSC-smstz",
  },
  description:
    "Complete school management system: students, teachers, classes, subjects, attendance and grades.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      style={
        {
          "--font-jakarta": '"Plus Jakarta Sans"',
          "--font-playfair": '"Playfair Display"',
        } as CSSProperties
      }
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href={FONT_LINK} />
      </head>
      <body className="min-h-screen app-body text-slate-900 antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
