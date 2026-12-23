import Link from "next/link";
import BrandMark from "@/components/BrandMark";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <BrandMark className="h-11 w-11 rounded-2xl" />
      <p className="mt-5 text-xs font-medium uppercase tracking-[0.18em] text-accent">
        Ошибка 404
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        Такой страницы нет
      </h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-foreground/55">
        Возможно, ссылка устарела. Вернитесь к расписанию семьи — там всё на месте.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center justify-center rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-accent-contrast transition-colors hover:bg-accent-hover"
      >
        К расписанию
      </Link>
    </div>
  );
}
