"use client";

import { useState, type FormEvent } from "react";
import Brand from "@/components/Brand";
import { useAuth } from "@/components/AuthProvider";
import { useFamily } from "@/components/FamilyProvider";
import { HomeIcon, LogOutIcon, UsersIcon } from "@/components/icons";
import { createFamily, joinFamily } from "@/lib/api";
import { MAX_FAMILY_NAME } from "@/lib/constants";
import { translateError } from "@/lib/errors";
import {
  cardClass,
  errorBoxClass,
  inputClass,
  primaryButtonClass,
} from "@/lib/styles";

export default function Onboarding() {
  const { user, displayName, signOut } = useAuth();
  const { refreshFamily } = useFamily();

  const [familyName, setFamilyName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);

    const name = familyName.trim().replace(/\s+/g, " ");
    if (!name) {
      setCreateError("Введите название семьи");
      return;
    }
    if (name.length > MAX_FAMILY_NAME) {
      setCreateError(`Название — не длиннее ${MAX_FAMILY_NAME} символов`);
      return;
    }

    setBusy("create");
    try {
      await createFamily(name);
      await refreshFamily();
    } catch (err) {
      setCreateError(translateError(err, "Не удалось создать семью"));
      setBusy(null);
    }
  }

  async function handleJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setJoinError(null);

    if (!code.trim()) {
      setJoinError("Введите код приглашения");
      return;
    }

    setBusy("join");
    try {
      await joinFamily(code);
      await refreshFamily();
    } catch (err) {
      setJoinError(translateError(err, "Не удалось присоединиться к семье"));
      setBusy(null);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between px-4 py-4 sm:px-6 sm:py-5">
        <Brand />
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm text-foreground/60 transition-colors hover:bg-foreground/5 hover:text-foreground"
        >
          <LogOutIcon className="h-4 w-4" />
          Выйти
        </button>
      </header>

      <main className="flex flex-1 items-center px-4 py-6 sm:px-6 sm:py-10">
        <div className="mx-auto w-full max-w-3xl">
          <div className="text-center">
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Здравствуйте, {displayName}!
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-foreground/60">
              Один аккаунт — одна семья. Создайте свою семью или присоединитесь к уже
              существующей по коду приглашения.
            </p>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <form
              onSubmit={handleCreate}
              className={`${cardClass} flex flex-col bg-background p-5 sm:p-6`}
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
                <HomeIcon className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-lg font-semibold tracking-tight">Создать семью</h2>
              <p className="mt-1 text-sm leading-relaxed text-foreground/60">
                Вы станете организатором: сможете приглашать участников и менять код
                приглашения.
              </p>

              <label className="mt-5 flex flex-col gap-1.5 text-sm font-medium">
                Название семьи
                <input
                  type="text"
                  value={familyName}
                  onChange={(event) => setFamilyName(event.target.value)}
                  required
                  maxLength={MAX_FAMILY_NAME}
                  placeholder="Например, Семья Ивановых"
                  className={inputClass}
                />
              </label>

              {createError && (
                <p role="alert" className={`${errorBoxClass} mt-3`}>
                  {createError}
                </p>
              )}

              <div className="mt-auto pt-5">
                <button
                  type="submit"
                  disabled={busy !== null}
                  className={`${primaryButtonClass} w-full`}
                >
                  {busy === "create" ? "Создаём…" : "Создать семью"}
                </button>
              </div>
            </form>

            <form
              onSubmit={handleJoin}
              className={`${cardClass} flex flex-col bg-background p-5 sm:p-6`}
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
                <UsersIcon className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-lg font-semibold tracking-tight">
                Присоединиться
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-foreground/60">
                Введите код приглашения из 8 символов — он начинается с P и действует
                только в «Семейных планах».
              </p>

              <label className="mt-5 flex flex-col gap-1.5 text-sm font-medium">
                Код приглашения
                <input
                  type="text"
                  value={code}
                  onChange={(event) =>
                    setCode(
                      event.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, "")
                        .slice(0, 8),
                    )
                  }
                  required
                  maxLength={8}
                  autoCapitalize="characters"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="P7K9M2XQ"
                  className={`${inputClass} text-center font-mono text-base uppercase tracking-[0.3em] placeholder:tracking-[0.3em] placeholder:text-foreground/25`}
                />
              </label>

              {joinError && (
                <p role="alert" className={`${errorBoxClass} mt-3`}>
                  {joinError}
                </p>
              )}

              <div className="mt-auto pt-5">
                <button
                  type="submit"
                  disabled={busy !== null}
                  className={`${primaryButtonClass} w-full`}
                >
                  {busy === "join" ? "Присоединяемся…" : "Присоединиться"}
                </button>
              </div>
            </form>
          </div>

          <div className="mt-6 rounded-xl border border-foreground/10 bg-foreground/[0.02] px-4 py-3 text-center text-xs leading-relaxed text-foreground/50">
            У «Семейных планов» своя семья и свой код приглашения — они не пересекаются
            с «Семейным бюджетом». Если вы уже состоите в семье там, здесь создайте
            семью заново или присоединитесь по коду из планов.
          </div>

          <p className="mt-4 text-center text-xs text-foreground/45">
            Вы вошли как {user?.email}
          </p>
        </div>
      </main>
    </div>
  );
}
