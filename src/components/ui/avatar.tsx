import Image from "next/image";

import { cx } from "@/lib/class-names";
import { initialsOf } from "@/lib/initials";
import { requireText } from "@/lib/required-text";

// A person's or seller's picture, or their initials when there is none
// (docs/UI.md). Round, the one place besides dots where `rounded-full` is
// used. Fixed sizes, so nothing moves while the picture loads.

export const AVATAR_SIZES = ["sm", "md", "lg"] as const;
export type AvatarSize = (typeof AVATAR_SIZES)[number];

/** Width and height in CSS pixels. */
export const AVATAR_PIXELS: Record<AvatarSize, number> = {
  sm: 32,
  md: 40,
  lg: 64,
};

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-16 text-xl",
};

export interface AvatarProps {
  /** The person's or seller's name: the picture's text alternative, and the source of the initials. */
  readonly name: string;
  /**
   * The picture, already resized when it was uploaded (.claude/rules/ui.md),
   * so it is shown as it is, without Next.js image optimization.
   */
  readonly src?: string;
  /** Default `md`: 32, 40 or 64 px. */
  readonly size?: AvatarSize;
  /** True when the name is shown right beside the avatar, so screen readers don't hear it twice. */
  readonly decorative?: boolean;
  /** Layout only, such as a margin. */
  readonly className?: string;
}

export function Avatar({
  name,
  src,
  size = "md",
  decorative = false,
  className,
}: AvatarProps) {
  const label = requireText(name, "The Avatar name");
  const classes = cx("shrink-0 rounded-full", SIZE_CLASSES[size], className);

  if (src !== undefined) {
    return (
      <Image
        src={src}
        alt={decorative ? "" : label}
        width={AVATAR_PIXELS[size]}
        height={AVATAR_PIXELS[size]}
        unoptimized
        className={cx(classes, "bg-surface object-cover")}
      />
    );
  }

  // The initials are read as one image with the full name, not letter by letter.
  return (
    <span
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? true : undefined}
      className={cx(
        classes,
        "inline-flex items-center justify-center bg-info-bg font-medium text-info-fg select-none",
      )}
    >
      <span aria-hidden="true">{initialsOf(label)}</span>
    </span>
  );
}
