"use client";

import { useState } from "react";
import AuthDialog, { type AuthMode } from "@/components/AuthDialog";
import Brand from "@/components/Brand";
import BrandMark from "@/components/BrandMark";
import {
  CalendarIcon,
  CheckIcon,
  MessageIcon,
  RouteIcon,
  SparklesIcon,
  UsersIcon,
} from "@/components/icons";
import { isApiConfigured } from "@/lib/apiClient";
import {
  errorBoxClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/lib/styles";

const PREVIEW_ROWS = [
  {
    name: "Аня",
    initial: "А",
    color: "#4f46e5",
    blocks: [
      { title: "Школа", left: 8.33, width: 41.67, color: "#4f46e5" },
      { title: "Бассейн", left: 66.67, width: 20.83, color: "#4f46e5" },
    ],
  },
  {
    name: "Сергей",
    initial: "С",
    color: "#e11d48",
    blocks: [{ title: "Работа", left: 16.67, width: 75, color: "#e11d48" }],
  },
  {
    name: "Оля",
    initial: "О",
    color: "#059669",
    blocks: [{ title: "Кружок", left: 58.33, width: 16.67, color: "#059669" }],
  },
];

const FEATURES = [
  {
    icon: CalendarIcon,
    title: "Расписание по часам",
    text: "Каждый отмечает, где и во сколько будет. Сетка дня показывает всех участников рядом: сразу видно, кто занят, а кто свободен.",
  },
  {
    icon: RouteIcon,
    title: "Помощь с дорогой",
    text: "Два понятных флага — «Нужно отвезти» и «Нужна машина». Внизу дня собирается сводка поездок и водителей.",
  },
  {
    icon: MessageIcon,
    title: "Чат у каждого события",
    text: "Под каждым планом — свой чат. Там удобно договориться, кто отвезёт, что взять и где встретиться.",
  },
  {
    icon: UsersIcon,
    title: "Общий чат семьи",
    text: "На главной всегда под рукой общий чат: новости, вопросы и договорённости для всех сразу.",
  },
];

const STEPS = [
  {
    n: "1",
    title: "Запишите план",
    text: "Название, место, дата и время. Отметьте, нужна ли помощь с дорогой.",
  },
  {
    n: "2",
    title: "Семья увидит",
    text: "План появится на общей сетке дня. Форма сама подскажет, кто занят в это время.",
  },
  {
    n: "3",
    title: "Договоритесь",
    text: "Обсудите детали в чате события или в общем чате семьи — без лишних звонков.",
  },
];

export default function Landing() {
  const [dialogMode, setDialogMode] = useState<AuthMode | null>(null);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
        <span className="sm:hidden">
          <BrandMark />
        </span>
        <span className="hidden sm:inline-flex">
          <Brand />
        </span>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setDialogMode("signin")}
            className="rounded-full px-3 py-2 text-sm font-medium text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground sm:px-4"
          >
            Войти
          </button>
          <button
            type="button"
            onClick={() => setDialogMode("signup")}
            className="inline-flex rounded-full bg-accent px-3 py-2 text-xs font-medium text-accent-contrast transition-colors hover:bg-accent-hover sm:px-4 sm:text-sm"
          >
            Создать аккаунт
          </button>
        </div>
      </header>

      {!isApiConfigured && (
        <div className="mx-auto w-full max-w-5xl px-4 pb-2 sm:px-6">
          <p className={errorBoxClass}>
            Подключение к API не настроено: скопируйте <code>.env.example</code> в{" "}
            <code>.env.local</code> и укажите <code>NEXT_PUBLIC_API_URL</code>.
          </p>
        </div>
      )}

      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-5xl gap-12 px-4 pb-14 pt-8 sm:px-6 sm:pt-12 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-10 lg:pb-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-foreground/10 bg-foreground/[0.03] px-3 py-1 text-xs font-medium text-foreground/65">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Для всей семьи — с любого устройства
            </span>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.25rem]">
              Кто где и когда — в одном расписании семьи
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-foreground/60 sm:text-lg">
              Записывайте планы по часам, отмечайте, кого нужно отвезти и кому нужна
              машина. Семья сразу видит, кто занят, а детали вы обсуждаете в чате
              события или в общем чате.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => setDialogMode("signup")}
                className={`${primaryButtonClass} px-5 py-3 text-[15px]`}
              >
                Начать планировать
              </button>
              <button
                type="button"
                onClick={() => setDialogMode("signin")}
                className={`${secondaryButtonClass} px-5 py-3 text-[15px]`}
              >
                У меня уже есть аккаунт
              </button>
            </div>
            <p className="mt-4 flex items-start gap-1.5 text-xs leading-relaxed text-foreground/45">
              <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
              Свой аккаунт для «Семейных планов»: данные хранятся на российском
              хостинге Timeweb и работают без VPN.
            </p>
          </div>

          {/* Превью приложения */}
          <div className="relative mx-auto w-full max-w-md" aria-hidden="true">
            <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-indigo-400/20 via-transparent to-sky-400/20 blur-2xl" />
            <div className="rounded-[1.75rem] border border-foreground/10 bg-background p-4 shadow-2xl shadow-black/10 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-foreground/45">
                    Вторник, 24 декабря
                  </p>
                  <p className="mt-1 text-lg font-semibold tracking-tight">
                    Расписание семьи
                  </p>
                </div>
                <span className="mt-0.5 rounded-full bg-accent/10 px-2.5 py-1 text-[11px] font-medium text-accent">
                  3 плана
                </span>
              </div>

              <div className="mt-4 space-y-2.5">
                {PREVIEW_ROWS.map((row) => (
                  <div key={row.name} className="flex items-center gap-2.5">
                    <span className="flex w-[70px] shrink-0 items-center gap-1.5">
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[8px] font-semibold"
                        style={{
                          backgroundColor: `${row.color}20`,
                          borderColor: `${row.color}55`,
                        }}
                      >
                        {row.initial}
                      </span>
                      <span className="truncate text-[10px] font-medium text-foreground/70 sm:text-[11px]">
                        {row.name}
                      </span>
                    </span>
                    <div className="relative h-8 flex-1 overflow-hidden rounded-lg bg-foreground/[0.035]">
                      {row.blocks.map((block) => (
                        <div
                          key={block.title}
                          className="absolute bottom-1 top-1 flex items-center overflow-hidden rounded-md border border-l-2 px-1 text-[8px] font-medium sm:px-1.5 sm:text-[9px]"
                          style={{
                            left: `${block.left}%`,
                            width: `${block.width}%`,
                            backgroundColor: `${block.color}22`,
                            borderColor: `${block.color}55`,
                            borderLeftColor: block.color,
                          }}
                        >
                          <span className="truncate">{block.title}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-1.5 flex justify-between pl-[80px] text-[9px] tabular-nums text-foreground/35">
                <span>08:00</span>
                <span>12:00</span>
                <span>16:00</span>
                <span>20:00</span>
              </div>

              <div className="mt-3.5 flex flex-wrap gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2.5 py-1 text-[10px] font-medium text-sky-700 dark:text-sky-300">
                  <RouteIcon className="h-3 w-3" />
                  Аню нужно отвезти в бассейн
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckIcon className="h-3 w-3" />
                  Сергей за рулём
                </span>
              </div>

              <div className="mt-4 rounded-2xl border border-foreground/10 bg-foreground/[0.02] p-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-accent/10 text-accent">
                    <MessageIcon className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold">
                    Чат события · Бассейн
                  </span>
                  <span className="ml-auto text-[10px] text-foreground/35">
                    только что
                  </span>
                </div>
                <div className="mt-2.5 space-y-2">
                  <div className="flex items-end gap-2">
                    <span
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[8px] font-semibold"
                      style={{
                        backgroundColor: "#e11d4820",
                        borderColor: "#e11d4855",
                      }}
                    >
                      С
                    </span>
                    <span className="rounded-xl rounded-bl-sm border border-foreground/10 bg-background px-2.5 py-1.5 text-[11px]">
                      Отвезу Аню к 16:00 🚗
                    </span>
                  </div>
                  <div className="flex justify-end">
                    <span className="rounded-xl rounded-br-sm bg-accent px-2.5 py-1.5 text-[11px] text-accent-contrast">
                      Спасибо! 🙌
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-foreground/10 bg-foreground/[0.015]">
          <div className="mx-auto w-full max-w-5xl px-4 py-14 sm:px-6 sm:py-16">
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.18em] text-foreground/45">
              <SparklesIcon className="h-4 w-4 text-accent" />
              Что уже умеет
            </p>
            <h2 className="mt-2 max-w-2xl text-2xl font-semibold tracking-tight sm:text-3xl">
              Ничего лишнего — только то, что помогает семье не пересекаться
            </h2>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2">
              {FEATURES.map((feature) => (
                <li
                  key={feature.title}
                  className="rounded-2xl border border-foreground/10 bg-background p-5"
                >
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
                    <feature.icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold tracking-tight">
                    {feature.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-foreground/60">
                    {feature.text}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="border-t border-foreground/10">
          <div className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6 sm:py-14">
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-foreground/45">
              Как это работает
            </p>
            <ol className="mt-6 grid gap-6 sm:grid-cols-3 sm:gap-8">
              {STEPS.map((step) => (
                <li key={step.n} className="flex gap-3.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-contrast">
                    {step.n}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold tracking-tight">{step.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-foreground/55">
                      {step.text}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <footer className="border-t border-foreground/10">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-1 px-4 py-5 text-xs text-foreground/45 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>Семейные планы</span>
          <span>Данные хранятся на российском хостинге Timeweb</span>
        </div>
      </footer>

      {dialogMode && (
        <AuthDialog initialMode={dialogMode} onClose={() => setDialogMode(null)} />
      )}
    </div>
  );
}
