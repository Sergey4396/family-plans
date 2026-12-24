import type { Metadata } from "next";
import AppShell from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Чат семьи",
};

export default function ChatPage() {
  return <AppShell view="chat" />;
}
