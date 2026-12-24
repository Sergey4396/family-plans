"use client";

import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { useFamily } from "@/components/FamilyProvider";
import BrandMark from "@/components/BrandMark";
import ChatView from "@/components/ChatView";
import HomeView from "@/components/HomeView";
import Landing from "@/components/Landing";
import Onboarding from "@/components/Onboarding";
import SettingsView from "@/components/settings/SettingsView";
import {
  CalendarIcon,
  LogOutIcon,
  MessageIcon,
  SettingsIcon,
} from "@/components/icons";
import { getInitials } from "@/lib/format";
import { primaryButtonClass, secondaryButtonClass } from "@/lib/styles";

export type ViewKey = "home" | "chat" | "settings";

type NavItem = {
  key: ViewKey;
  href: string;
  label: string;
  icon: typeof CalendarIcon;
};

/** Верхняя навигация на компьютере: общий чат и так на главной справа. */
const DESKTOP_NAV_ITEMS: NavItem[] = [
  { key: "home", href: "/", label: "Расписание", icon: CalendarIcon },
  { key: "settings", href: "/settings/", label: "Настройки", icon: SettingsIcon },
];

/** Нижняя навигация на телефоне: чат вынесен в отдельную вкладку. */
const MOBILE_NAV_ITEMS: NavItem[] = [
  { key: "home", href: "/", label: "Планы", icon: CalendarIcon },
  { key: "chat", href: "/chat/", label: "Чат", icon: MessageIcon },
  { key: "settings", href: "/settings/", label: "Настройки", icon: SettingsIcon },
];

export default function AppShell({ view }: { view: ViewKey }) {
  const { user, loading: authLoading } = useAuth();
  const { family, loading: familyLoading, error, refreshFamily } = useFamily();

  if (authLoading) {
    return <FullScreenSpinner text="Загружаем…" />;
  }

  if (!user) {
    return <Landing />;
  }

  if (familyLoading) {
    return <FullScreenSpinner text="Загружаем данные семьи…" />;
  }

  if (error && !family) {
    return <LoadErrorScreen message={error} onRetry={() => void refreshFamily()} />;
  }

  if (!family) {
    return <Onboarding />;
  }

  return <Workspace view={view} />;
}

function FullScreenSpinner({ text }: { text: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <BrandMark />
      <span
        className="h-5 w-5 animate-spin rounded-full border-2 border-foreground/15 border-t-foreground/70"
        aria-hidden="true"
      />
      <p className="text-sm text-foreground/50">{text}</p>
    </div>
  );
}

function LoadErrorScreen({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  const { signOut } = useAuth();
  const showSetupHint =
    message.toLowerCase().includes("does not exist") ||
    message.includes("миграц") ||
    message.includes("настроен");

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-foreground/10 bg-background p-6 text-center shadow-sm">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/10 text-2xl text-red-500">
          !
        </span>
        <h1 className="mt-4 text-lg font-semibold tracking-tight">
          Не удалось загрузить данные
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-foreground/60">{message}</p>
        {showSetupHint && (
          <p className="mt-3 rounded-lg border border-foreground/10 bg-foreground/[0.02] px-3 py-2 text-xs leading-relaxed text-foreground/50">
            Если приложение запущено впервые, примените SQL-миграцию из папки{" "}
            <code className="font-mono">supabase/migrations</code> к проекту Supabase.
          </p>
        )}
        <div className="mt-5 flex flex-col-reverse justify-center gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => void signOut()}
            className={secondaryButtonClass}
          >
            Выйти
          </button>
          <button type="button" onClick={onRetry} className={primaryButtonClass}>
            Повторить
          </button>
        </div>
      </div>
    </div>
  );
}

function Workspace({ view }: { view: ViewKey }) {
  const { user, displayName, signOut } = useAuth();
  const { family, members } = useFamily();

  if (!family) {
    return null;
  }

  const myName =
    members.find((member) => member.userId === user?.id)?.displayName ??
    displayName ??
    "Участник";
  const initials = getInitials(myName);

  const isChat = view === "chat";

  return (
    <div
      className={
        isChat
          ? "flex h-dvh flex-col overflow-hidden"
          : "flex min-h-dvh flex-col"
      }
    >
      <header className="sticky top-0 z-30 shrink-0 border-b border-foreground/10 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
          <Link
            href="/"
            className="flex min-w-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <BrandMark />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-semibold tracking-tight">
                Семейные планы
              </span>
              <span className="block truncate text-[11px] font-medium text-foreground/45">
                {family.name}
              </span>
            </span>
          </Link>

          <nav
            aria-label="Разделы"
            className="hidden items-center gap-1 rounded-full border border-foreground/10 bg-foreground/[0.02] p-1 lg:flex"
          >
            {DESKTOP_NAV_ITEMS.map((item) => {
              const active = item.key === view;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-foreground text-background"
                      : "text-foreground/60 hover:bg-foreground/5 hover:text-foreground"
                  }`}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5">
            <Link
              href="/settings/"
              aria-label="Профиль и настройки"
              title={myName}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-accent/10 text-xs font-semibold text-accent ring-1 ring-accent/20 transition-colors hover:bg-accent/15 lg:hidden"
            >
              {initials}
            </Link>
            <span className="hidden items-center gap-1.5 lg:flex">
              <Link
                href="/settings/"
                title={myName}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-accent/10 text-[11px] font-semibold text-accent ring-1 ring-accent/20 transition-colors hover:bg-accent/15"
              >
                {initials}
              </Link>
              <button
                type="button"
                onClick={() => void signOut()}
                aria-label="Выйти из аккаунта"
                title="Выйти из аккаунта"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-foreground/45 transition-colors hover:bg-foreground/5 hover:text-foreground"
              >
                <LogOutIcon className="h-4 w-4" />
              </button>
            </span>
          </div>
        </div>
      </header>

      <main
        className={
          isChat
            ? "mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col px-3 pb-[calc(4.25rem+env(safe-area-inset-bottom))] pt-3 sm:px-6 lg:max-w-4xl lg:pb-8 lg:pt-6"
            : "mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-6 sm:pt-8 lg:pb-16"
        }
      >
        {view === "home" && <HomeView />}
        {view === "chat" && <ChatView />}
        {view === "settings" && <SettingsView />}
      </main>

      <nav
        aria-label="Разделы"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-foreground/10 bg-background/90 backdrop-blur-md lg:hidden"
      >
        <div
          className="grid grid-cols-3"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          {MOBILE_NAV_ITEMS.map((item) => {
            const active = item.key === view;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
                  active
                    ? "text-accent"
                    : "text-foreground/45 hover:text-foreground/75"
                }`}
              >
                <item.icon className={`h-5 w-5 ${active ? "" : "opacity-80"}`} />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
