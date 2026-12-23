"use client";

import { useEffect, useState, type FormEvent } from "react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { translateError } from "@/lib/errors";
import {
  errorBoxClass,
  inputClass,
  primaryButtonClass,
  successBoxClass,
} from "@/lib/styles";

export type AuthMode = "signin" | "signup";

type AuthDialogProps = {
  initialMode: AuthMode;
  onClose: () => void;
};

export default function AuthDialog({ initialMode, onClose }: AuthDialogProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setError(null);
    setNotice(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!isSupabaseConfigured || !supabase) {
      setError("Авторизация пока не настроена: не заданы ключи Supabase.");
      return;
    }

    setSubmitting(true);
    try {
      const cleanEmail = email.trim();

      if (mode === "signin") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (signInError) {
          throw signInError;
        }
        onClose();
        return;
      }

      const cleanName = name.trim();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { display_name: cleanName },
          emailRedirectTo: window.location.origin,
        },
      });
      if (signUpError) {
        throw signUpError;
      }

      if (data.session) {
        onClose();
      } else {
        setPassword("");
        setNotice(
          `Мы отправили письмо на ${cleanEmail}. Перейдите по ссылке из него, чтобы подтвердить аккаунт, а затем войдите.`,
        );
      }
    } catch (err) {
      setError(translateError(err, "Не удалось войти. Проверьте данные и попробуйте ещё раз."));
    } finally {
      setSubmitting(false);
    }
  }

  const isSignUp = mode === "signup";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-dialog-title"
        className="relative max-h-[93dvh] w-full overflow-y-auto rounded-t-3xl border border-foreground/10 bg-background p-6 text-foreground shadow-2xl sm:max-w-sm sm:rounded-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-foreground/50 transition-colors hover:bg-foreground/5 hover:text-foreground"
        >
          ✕
        </button>

        <h2 id="auth-dialog-title" className="pr-8 text-xl font-semibold tracking-tight">
          {isSignUp ? "Создать аккаунт" : "С возвращением"}
        </h2>
        <p className="mt-1 text-sm text-foreground/60">
          {isSignUp
            ? "Пара шагов — и можно планировать вместе."
            : "Войдите, чтобы продолжить планировать вместе."}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-1 rounded-lg bg-foreground/5 p-1">
          <button
            type="button"
            onClick={() => switchMode("signin")}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              !isSignUp
                ? "bg-background shadow-sm"
                : "text-foreground/60 hover:text-foreground"
            }`}
          >
            Войти
          </button>
          <button
            type="button"
            onClick={() => switchMode("signup")}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              isSignUp
                ? "bg-background shadow-sm"
                : "text-foreground/60 hover:text-foreground"
            }`}
          >
            Регистрация
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
          {isSignUp && (
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Как вас зовут
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                minLength={2}
                maxLength={30}
                autoComplete="given-name"
                placeholder="Например, Сергей"
                className={inputClass}
              />
            </label>
          )}

          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              autoComplete="email"
              placeholder="you@example.com"
              className={inputClass}
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Пароль
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={6}
              autoComplete={isSignUp ? "new-password" : "current-password"}
              placeholder={isSignUp ? "Минимум 6 символов" : "Ваш пароль"}
              className={inputClass}
            />
          </label>

          {error && (
            <p role="alert" className={errorBoxClass}>
              {error}
            </p>
          )}

          {notice && (
            <p role="status" className={successBoxClass}>
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`${primaryButtonClass} w-full`}
          >
            {submitting ? "Минутку…" : isSignUp ? "Зарегистрироваться" : "Войти"}
          </button>
        </form>

        <p className="mt-4 text-center text-xs leading-relaxed text-foreground/45">
          {isSignUp
            ? "Уже есть аккаунт? Переключитесь на вкладку «Войти»."
            : "Аккаунт общий с другими приложениями — входить можно с тем же email."}
        </p>
      </div>
    </div>
  );
}
