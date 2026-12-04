"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

import styles from "./gallery.module.css";

/**
 * A Button that starts loading when pressed and stays loading until "Finish
 * saving" is pressed, with a count of the presses that got through. The
 * keyboard tests (tests/dev-ui) press it with Enter, Space and the mouse
 * while it loads and expect the count not to move.
 */
export function PendingButtonDemo() {
  const [presses, setPresses] = useState(0);
  const [saving, setSaving] = useState(false);

  return (
    <div className={styles.row} data-demo="pending-button">
      <Button
        loading={saving}
        loadingLabel="Saving"
        onPress={() => {
          setPresses((count) => count + 1);
          setSaving(true);
        }}
      >
        Save
      </Button>
      <Button
        variant="secondary"
        isDisabled={!saving}
        onPress={() => setSaving(false)}
      >
        Finish saving
      </Button>
      <output data-presses={presses}>Pressed {presses} times</output>
    </div>
  );
}
