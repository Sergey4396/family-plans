import type { Metadata } from "next";
import AppShell from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Настройки",
};

export default function SettingsPage() {
  return <AppShell view="settings" />;
}
