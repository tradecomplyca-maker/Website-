import { cx } from "@/lib/class-names";

// A placeholder in the shape of content that is still loading (docs/UI.md),
// the same size as what replaces it, so nothing jumps when it arrives. It is
// hidden from screen readers: the region that loads says it is busy
// (`aria-busy`) and what it is loading. It pulses gently, and not at all
// when the user prefers reduced motion.

export const SKELETON_SHAPES = ["text", "block", "circle"] as const;
export type SkeletonShape = (typeof SKELETON_SHAPES)[number];

const PULSE = "animate-pulse rounded bg-border";

/** The Avatar sizes: 32, 40 and 64 px. */
const CIRCLE_SIZES = {
  sm: "size-8",
  md: "size-10",
  lg: "size-16",
} as const;

export type SkeletonProps =
  | {
      /** Lines of body text, each as tall as a line of `text-base` (24 px); the last one is shorter. */
      readonly shape: "text";
      /** Default 3. */
      readonly lines?: number;
      /** Layout only, such as a width. */
      readonly className?: string;
    }
  | {
      /** A picture, chart or card. */
      readonly shape: "block";
      /** The size of what loads here, such as `aspect-16/10 w-full`. Default `h-24 w-full`. */
      readonly className?: string;
    }
  | {
      /** An avatar. */
      readonly shape: "circle";
      /** The Avatar size it stands in for. Default `md`. */
      readonly size?: keyof typeof CIRCLE_SIZES;
      /** Layout only, such as a margin. */
      readonly className?: string;
    };

export function Skeleton(props: SkeletonProps) {
  if (props.shape === "block") {
    return (
      <div
        aria-hidden="true"
        className={cx(PULSE, props.className ?? "h-24 w-full")}
      />
    );
  }
  if (props.shape === "circle") {
    const size = props.size ?? "md";
    return (
      <div
        aria-hidden="true"
        className={cx(
          "shrink-0 animate-pulse rounded-full bg-border",
          CIRCLE_SIZES[size],
          props.className,
        )}
      />
    );
  }
  const lines = Math.max(1, Math.floor(props.lines ?? 3));
  return (
    <div aria-hidden="true" className={cx("grid", props.className)}>
      {Array.from({ length: lines }, (_, index) => (
        <div key={index} className="py-1">
          <div
            className={cx(
              PULSE,
              "h-4",
              index === lines - 1 && lines > 1 ? "w-3/5" : "w-full",
            )}
          />
        </div>
      ))}
    </div>
  );
}
