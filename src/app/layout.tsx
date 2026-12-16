import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { PwaRegister } from "@/components/pwa";
import { AccountProvider } from "@/components/account-provider";
import { SyllabusProvider } from "@/components/syllabus-provider";
import { LanguageProvider } from "@/lib/i18n/use-lang";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nexus CBT",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
  description: "Bilingual mock tests for UP Board, JEE and NEET. हिंदी और अंग्रेज़ी में मॉक टेस्ट।",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B0F17",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <LanguageProvider>
          <AccountProvider>
            <SyllabusProvider>{children}</SyllabusProvider>
          </AccountProvider>
          <PwaRegister />
        </LanguageProvider>
      </body>
    </html>
  );
}
