import { getInitials } from "@/lib/format";
import { memberSoftStyle } from "@/lib/members";

type MemberAvatarProps = {
  name: string;
  color: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  title?: string;
};

const SIZE_CLASSES: Record<NonNullable<MemberAvatarProps["size"]>, string> = {
  xs: "h-6 w-6 text-[9px]",
  sm: "h-8 w-8 text-[10px]",
  md: "h-9 w-9 text-xs",
  lg: "h-11 w-11 text-sm",
};

export default function MemberAvatar({
  name,
  color,
  size = "md",
  className = "",
  title,
}: MemberAvatarProps) {
  return (
    <span
      title={title ?? name}
      aria-hidden="true"
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full border font-semibold leading-none ${SIZE_CLASSES[size]} ${className}`}
      style={memberSoftStyle(color)}
    >
      {getInitials(name)}
    </span>
  );
}
