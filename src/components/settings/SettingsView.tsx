"use client";

import FamilyCard from "@/components/settings/FamilyCard";
import ProfileCard from "@/components/settings/ProfileCard";

export default function SettingsView() {
  return (
    <div className="fp-rise mx-auto flex w-full max-w-3xl flex-col gap-5">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-accent">
          Настройки
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
          Профиль и семья
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-foreground/55 sm:text-[15px]">
          Ваше имя, состав семьи в «Семейных планах», код приглашения и выход из семьи.
          Изменения сразу видны всем участникам.
        </p>
      </div>

      <ProfileCard />
      <FamilyCard />
    </div>
  );
}
