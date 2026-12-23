import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AuthProvider } from "@/components/AuthProvider";
import { FamilyProvider } from "@/components/FamilyProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Семейные планы — кто где и когда",
    template: "%s — Семейные планы",
  },
  description:
    "Общее расписание семьи по часам: планы на ближайшие дни, помощь с дорогой и машиной, чат у каждого события и общий чат семьи.",
  applicationName: "Семейные планы",
  authors: [{ name: "Семейные планы" }],
  openGraph: {
    title: "Семейные планы — кто где и когда",
    description:
      "Планы семьи по часам, сводка поездок и водителей, чат события и общий чат — в одном месте.",
    type: "website",
    locale: "ru_RU",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b12" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className="h-full" data-scroll-behavior="smooth">
      <body className="flex min-h-full flex-col antialiased">
        <AuthProvider>
          <FamilyProvider>{children}</FamilyProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
