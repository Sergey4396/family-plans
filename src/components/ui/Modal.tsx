"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { XIcon } from "@/components/icons";
import { iconButtonClass } from "@/lib/styles";

type ModalProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Дополнительные кнопки в шапке слева от крестика. */
  headerActions?: ReactNode;
  size?: "md" | "lg" | "xl" | "3xl";
  /** Классы для прокручиваемой области под заголовком. */
  bodyClassName?: string;
  /** Дополнительные классы для самой панели (высота и т. п.). */
  panelClassName?: string;
};

const SIZE_CLASSES: Record<NonNullable<ModalProps["size"]>, string> = {
  md: "sm:max-w-md",
  lg: "sm:max-w-lg",
  xl: "sm:max-w-xl",
  "3xl": "sm:max-w-3xl",
};

/**
 * Модальное окно: на десктопе — по центру, на телефоне — «шторка» снизу.
 * Закрывается по Esc, клику по фону и кнопке ✕.
 */
export default function Modal({
  title,
  subtitle,
  onClose,
  children,
  headerActions,
  size = "lg",
  bodyClassName,
  panelClassName = "",
}: ModalProps) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onCloseRef.current();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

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
        aria-labelledby="modal-title"
        className={`flex max-h-[93dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-foreground/10 bg-background text-foreground shadow-2xl sm:rounded-2xl ${SIZE_CLASSES[size]} ${panelClassName}`}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-foreground/10 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id="modal-title"
              className="break-words text-lg font-semibold leading-snug tracking-tight"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-sm text-foreground/55">{subtitle}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть"
              className={`${iconButtonClass} -mr-1 -mt-0.5`}
            >
              <XIcon className="h-5 w-5" />
            </button>
          </div>
        </div>
        {bodyClassName ? (
          <div className={bodyClassName}>{children}</div>
        ) : (
          <div className="overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
