"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useFamily } from "@/components/FamilyProvider";
import MemberAvatar from "@/components/MemberAvatar";
import { LogOutIcon, UserIcon } from "@/components/icons";
import { updateProfileName } from "@/lib/api";
import { translateError } from "@/lib/errors";
import { getMemberColor } from "@/lib/members";
import { supabase } from "@/lib/supabase";
import {
  cardClass,
  errorBoxClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  successBoxClass,
} from "@/lib/styles";

export default function ProfileCard() {
  const { user, signOut } = useAuth();
  const { members, refreshMembers } = useFamily();

  const myMember = members.find((member) => member.userId === user?.id);
  const currentName = myMember?.displayName ?? user?.email ?? "";

  const [name, setName] = useState(currentName);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(
    null,
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const clean = name.trim().replace(/\s+/g, " ");
    if (clean.length < 1 || clean.length > 60) {
      setMessage({ tone: "error", text: "Имя должно быть от 1 до 60 символов" });
      return;
    }
    if (!user) {
      setMessage({ tone: "error", text: "Нужно войти в аккаунт" });
      return;
    }

    setBusy(true);
    setMessage(null);
    try {
      await updateProfileName(user.id, clean);
      if (supabase) {
        try {
          await supabase.auth.updateUser({ data: { display_name: clean } });
        } catch {
          // Имя в профиле уже сохранено — метаданные Auth не критичны.
        }
      }
      await refreshMembers();
      setName(clean);
      setMessage({ tone: "ok", text: "Имя сохранено" });
    } catch (err) {
      setMessage({ tone: "error", text: translateError(err, "Не удалось сохранить имя") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${cardClass} bg-background p-5 sm:p-6`}>
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
          <UserIcon className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-base font-semibold tracking-tight">Профиль</h2>
          <p className="mt-0.5 text-sm text-foreground/55">
            Имя видят остальные участники семьи, email — только вы
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="profile-name" className="text-sm font-medium">
            Ваше имя
          </label>
          <div className="flex items-center gap-2">
            <MemberAvatar
              name={name.trim() || currentName}
              color={getMemberColor(members, user?.id ?? "")}
              size="md"
            />
            <input
              id="profile-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={60}
              required
              autoComplete="given-name"
              className={inputClass}
            />
            <button
              type="submit"
              disabled={busy || name.trim().replace(/\s+/g, " ") === currentName}
              className={`${primaryButtonClass} shrink-0`}
            >
              {busy ? "Сохраняем…" : "Сохранить"}
            </button>
          </div>
        </div>

        {message && (
          <p
            role={message.tone === "error" ? "alert" : "status"}
            className={message.tone === "error" ? errorBoxClass : successBoxClass}
          >
            {message.text}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-foreground/10 pt-4">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-foreground/45">
              Email для входа
            </p>
            <p className="mt-0.5 truncate text-sm text-foreground/75">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className={`${secondaryButtonClass} px-3.5 py-2 text-xs`}
          >
            <LogOutIcon className="h-4 w-4" />
            Выйти из аккаунта
          </button>
        </div>
      </form>
    </section>
  );
}
