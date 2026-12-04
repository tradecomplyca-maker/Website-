/**
 * Joins class names, skipping the empty ones, so a component can write
 * `cx("base", isActive && "active")`. Duplicates and conflicts are not
 * resolved: components keep their class lists free of conflicts instead.
 */
export function cx(
  ...classNames: readonly (string | false | null | undefined)[]
): string {
  return classNames.filter(Boolean).join(" ");
}
