"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useFamily } from "@/components/FamilyProvider";
import MemberAvatar from "@/components/MemberAvatar";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import {
  CheckIcon,
  CopyIcon,
  PencilIcon,
  UsersIcon,
  XIcon,
} from "@/components/icons";
import {
  leaveFamily,
  regenerateInviteCode,
  removeMember,
  renameFamily,
} from "@/lib/api";
import { copyTextToClipboard } from "@/lib/clipboard";
import { MAX_FAMILY_NAME } from "@/lib/constants";
import { translateError } from "@/lib/errors";
import { formatCount } from "@/lib/format";
import { getMemberColor } from "@/lib/members";
import {
  cardClass,
  dangerButtonClass,
  errorBoxClass,
  iconButtonClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/lib/styles";
import type { Member } from "@/lib/types";

type ConfirmState =
  | { type: "regenerate" }
  | { type: "remove"; member: Member }
  | { type: "leave" }
  | null;

export default function FamilyCard() {
  const { user } = useAuth();
  const { family, role, members, refreshFamily, refreshMembers } = useFamily();

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  if (!family) {
    return null;
  }

  const isOwner = role === "owner";
  const myId = user?.id ?? "";
  const otherMembers = members.filter((member) => member.userId !== myId);
  const isSoleOwner = isOwner && otherMembers.length === 0;

  async function handleCopy() {
    if (!family) {
      return;
    }
    setCopyError(null);
    const ok = await copyTextToClipboard(family.inviteCode);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      setCopyError(
        "Не удалось скопировать автоматически — выделите код и скопируйте вручную.",
      );
    }
  }

  async function handleRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!family || nameBusy) {
      return;
    }
    const name = nameDraft.trim().replace(/\s+/g, " ");
    if (!name) {
      setNameError("Введите название семьи");
      return;
    }
    if (name.length > MAX_FAMILY_NAME) {
      setNameError(`Название — не длиннее ${MAX_FAMILY_NAME} символов`);
      return;
    }
    setNameBusy(true);
    setNameError(null);
    try {
      await renameFamily(family.id, name);
      await refreshFamily();
      setEditingName(false);
    } catch (err) {
      setNameError(translateError(err, "Не удалось переименовать семью"));
    } finally {
      setNameBusy(false);
    }
  }

  async function handleConfirm() {
    if (!family || !confirm || confirmBusy) {
      return;
    }
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      if (confirm.type === "regenerate") {
        await regenerateInviteCode(family.id);
        await refreshFamily();
      } else if (confirm.type === "remove") {
        await removeMember(family.id, confirm.member.userId);
        await refreshMembers();
      } else {
        await leaveFamily(family.id);
        await refreshFamily();
      }
      setConfirm(null);
    } catch (err) {
      setConfirmError(translateError(err, "Не удалось выполнить действие"));
    } finally {
      setConfirmBusy(false);
    }
  }

  let confirmTitle = "";
  let confirmDescription = "";
  let confirmLabel = "Подтвердить";
  if (confirm?.type === "regenerate") {
    confirmTitle = "Обновить код приглашения?";
    confirmDescription =
      "Старый код перестанет работать. Участники, которые уже присоединились к семье, останутся в ней.";
    confirmLabel = "Обновить код";
  } else if (confirm?.type === "remove") {
    confirmTitle = `Исключить участника «${confirm.member.displayName}»?`;
    confirmDescription =
      "Участник потеряет доступ к планам и чатам этой семьи. Его планы перестанут показываться семье, а сообщения в общих чатах останутся.";
    confirmLabel = "Исключить";
  } else if (confirm?.type === "leave") {
    confirmTitle = "Выйти из семьи?";
    confirmLabel = "Выйти из семьи";
    if (isSoleOwner) {
      confirmDescription =
        "Вы единственный участник. Вместе с выходом будут удалены планы, чаты и все данные этой семьи в «Семейных планах». Это действие нельзя отменить.";
    } else if (isOwner) {
      confirmDescription = `Вы организатор. После выхода организатором станет ${
        otherMembers[0]?.displayName ?? "следующий участник"
      }. Доступ к планам и чатам семьи будет потерян.`;
    } else {
      confirmDescription =
        "Вы потеряете доступ к планам и чатам этой семьи. Ваши планы перестанут показываться у семьи, а сообщения в общих чатах останутся.";
    }
  }

  return (
    <section className={`${cardClass} bg-background p-5 sm:p-6`}>
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
          <UsersIcon className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-base font-semibold tracking-tight">Семья</h2>
          <p className="mt-0.5 text-sm text-foreground/55">
            Название, участники и код приглашения
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-5">
        <div className="flex items-start gap-2.5 rounded-xl border border-accent/20 bg-accent/[0.04] px-3.5 py-3 text-xs leading-relaxed text-foreground/60">
          <UsersIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <p>
            Это отдельная семья для «Семейных планов»: свой состав, владелец и код
            приглашения. С семьёй в «Семейном бюджете» она не пересекается.
          </p>
        </div>

        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-foreground/45">
            Название
          </p>
          {editingName && isOwner ? (
            <form onSubmit={handleRename} className="mt-1.5 flex flex-col gap-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(event) => setNameDraft(event.target.value)}
                  maxLength={MAX_FAMILY_NAME}
                  aria-label="Название семьи"
                  autoFocus
                  className={inputClass}
                />
                <button
                  type="submit"
                  disabled={nameBusy}
                  className={`${primaryButtonClass} shrink-0`}
                >
                  {nameBusy ? "…" : "Сохранить"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingName(false);
                    setNameError(null);
                  }}
                  disabled={nameBusy}
                  aria-label="Отменить редактирование"
                  className={`${secondaryButtonClass} shrink-0 px-3`}
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </div>
              {nameError && <p className={errorBoxClass}>{nameError}</p>}
            </form>
          ) : (
            <div className="mt-1 flex items-center gap-1.5">
              <p className="break-words text-lg font-semibold tracking-tight">
                {family.name}
              </p>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(family.name);
                    setNameError(null);
                    setEditingName(true);
                  }}
                  aria-label="Переименовать семью"
                  title="Переименовать семью"
                  className={iconButtonClass}
                >
                  <PencilIcon className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-foreground/10 bg-foreground/[0.02] p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-foreground/45">
            Код приглашения
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="font-mono text-2xl font-semibold tracking-[0.28em]">
              {family.inviteCode}
            </span>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className={`${secondaryButtonClass} px-3 py-2 text-xs`}
            >
              {copied ? (
                <>
                  <CheckIcon className="h-4 w-4" />
                  Скопировано
                </>
              ) : (
                <>
                  <CopyIcon className="h-4 w-4" />
                  Копировать
                </>
              )}
            </button>
            {isOwner && (
              <button
                type="button"
                onClick={() => {
                  setConfirmError(null);
                  setConfirm({ type: "regenerate" });
                }}
                className="text-xs font-medium text-foreground/50 underline-offset-2 transition-colors hover:text-foreground hover:underline"
              >
                Обновить код
              </button>
            )}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-foreground/50">
            Передайте код близким — пусть введут его в «Семейных планах» после
            регистрации. В «Семейном бюджете» этот код не действует.
            {!isOwner && " Обновить код может только организатор."}
          </p>
          {copyError && <p className={`${errorBoxClass} mt-2`}>{copyError}</p>}
        </div>

        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-foreground/45">
            Участники{" "}
            <span className="normal-case tracking-normal text-foreground/35">
              · {formatCount(members.length, "человек", "человека", "человек")}
            </span>
          </p>
          <ul className="mt-2 divide-y divide-foreground/[0.06] rounded-xl border border-foreground/10">
            {members.map((member) => {
              const isMe = member.userId === myId;
              return (
                <li key={member.userId} className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
                  <MemberAvatar
                    name={member.displayName}
                    color={getMemberColor(members, member.userId)}
                    size="md"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {member.displayName}
                      {isMe && (
                        <span className="ml-1.5 text-xs font-normal text-foreground/45">
                          это вы
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-foreground/45">
                      {member.role === "owner" ? "Организатор" : "Участник"}
                    </span>
                  </span>
                  {isOwner && !isMe && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmError(null);
                        setConfirm({ type: "remove", member });
                      }}
                      aria-label={`Исключить участника ${member.displayName}`}
                      title="Исключить участника"
                      className={`${iconButtonClass} hover:bg-red-500/10 hover:text-red-500`}
                    >
                      <XIcon className="h-4 w-4" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="flex flex-col gap-3 border-t border-foreground/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium">Выйти из семьи</p>
            <p className="mt-0.5 text-xs leading-relaxed text-foreground/50">
              {isSoleOwner
                ? "Вы единственный участник — вместе с выходом семья и все её данные в «Семейных планах» будут удалены."
                : isOwner
                  ? "Права организатора перейдут следующему участнику."
                  : "Доступ к планам и чатам семьи будет закрыт."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmError(null);
              setConfirm({ type: "leave" });
            }}
            className={`${dangerButtonClass} shrink-0 self-start px-3.5 py-2 text-xs sm:self-auto`}
          >
            Выйти из семьи
          </button>
        </div>
      </div>

      {confirm && (
        <ConfirmDialog
          title={confirmTitle}
          description={confirmDescription}
          confirmLabel={confirmLabel}
          busy={confirmBusy}
          error={confirmError}
          onConfirm={() => void handleConfirm()}
          onCancel={() => {
            if (!confirmBusy) {
              setConfirm(null);
              setConfirmError(null);
            }
          }}
        />
      )}
    </section>
  );
}
