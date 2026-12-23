import { LogoIcon } from "@/components/icons";

export default function BrandMark({ className = "" }: { className?: string }) {
  return (
    <span
      className={`fp-brand-mark inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${className}`}
    >
      <LogoIcon className="h-5 w-5" />
    </span>
  );
}
