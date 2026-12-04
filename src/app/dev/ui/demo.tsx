import type { ReactNode } from "react";

import styles from "./gallery.module.css";

/**
 * One labelled example on /dev/ui, such as "Disabled". Shared by the
 * server-rendered gallery (./component-gallery.tsx) and the interactive
 * form demos (./form-demos.tsx), so every section reads the same.
 */
export function Demo({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className={styles.demo}>
      <p className={styles.label}>{label}</p>
      {children}
    </div>
  );
}
