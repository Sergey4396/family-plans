import BrandMark from "@/components/BrandMark";

export default function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2.5">
      <BrandMark />
      <span className="flex min-w-0 flex-col leading-none">
        <span className="truncate text-[15px] font-semibold tracking-tight">
          Семейные планы
        </span>
        {!compact && (
          <span className="mt-1 truncate text-[11px] font-medium uppercase tracking-wider text-foreground/45">
            кто где и когда
          </span>
        )}
      </span>
    </span>
  );
}
