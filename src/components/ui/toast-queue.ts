"use client";

import {
  UNSTABLE_ToastQueue as AriaToastQueue,
  type ToastOptions,
} from "react-aria-components/Toast";

import { requireText } from "@/lib/required-text";

// The queue behind the toasts (docs/UI.md, D-029): at most three show at
// once, the newest first; success and info toasts close on their own after
// a few seconds, errors stay until the user closes them. React Aria's
// queue keeps the order and the limit; this class owns the timing, so that
// a toast's time only runs while it is on screen and not while the reader
// rests the pointer on the toasts or has focus in them.

export const TOAST_TONES = ["success", "error", "info"] as const;
export type ToastTone = (typeof TOAST_TONES)[number];

/** At most this many toasts show at once; older ones wait out of view. */
export const MAX_VISIBLE_TOASTS = 3;

/**
 * How long a success or info toast stays on screen, in milliseconds, not
 * counting time while it is paused or waiting out of view. Long enough to
 * read two short lines; the region also pauses it while hovered or focused
 * (WCAG 2.2.1), and nothing in a toast is needed later.
 */
export const TOAST_TIMEOUT_MS = 6000;

export interface ToastContent {
  readonly tone: ToastTone;
  /** What happened, in a few words, such as "Draft saved". */
  readonly title: string;
  /** One more sentence, if needed, such as what to do about an error. */
  readonly description?: string;
}

/** How long a toast of this tone stays, or null for one that stays until closed. */
export function toastTimeout(tone: ToastTone): number | null {
  return tone === "error" ? null : TOAST_TIMEOUT_MS;
}

/** A countdown that can pause and resume, keeping the time left. */
class DismissTimer {
  private remaining: number;
  private startedAt = 0;
  private timeout: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly onEnd: () => void,
    duration: number,
  ) {
    this.remaining = duration;
  }

  resume(): void {
    if (this.timeout !== null) return;
    this.startedAt = Date.now();
    this.timeout = setTimeout(() => {
      this.timeout = null;
      this.onEnd();
    }, this.remaining);
  }

  pause(): void {
    if (this.timeout === null) return;
    clearTimeout(this.timeout);
    this.timeout = null;
    this.remaining -= Date.now() - this.startedAt;
  }
}

export interface ShowToastOptions {
  /** Called once the toast closes, by the user or on its own. */
  readonly onClose?: () => void;
}

/**
 * The toasts of one page. Create one for the app and pass it to the
 * ToastRegion (./toast.tsx); `add` shows a toast and returns its key,
 * `close` closes one. A toast's tone decides its timeout: options that set
 * one are ignored.
 */
export class ToastQueue extends AriaToastQueue<ToastContent> {
  private readonly timers = new Map<string, DismissTimer>();
  private paused = false;

  constructor() {
    super({ maxVisibleToasts: MAX_VISIBLE_TOASTS });
    // Runs whenever the visible toasts change, before the region renders.
    this.subscribe(() => this.updateTimers());
  }

  /** Shows a toast, newest first, and returns its key. Throws on an empty title or description. */
  override add(content: ToastContent, options?: ToastOptions): string {
    requireText(content.title, "The toast title");
    if (content.description !== undefined) {
      requireText(content.description, "The toast description");
    }
    // No `timeout` for React Aria: this class runs the timers.
    return super.add(content, { onClose: options?.onClose });
  }

  override close(key: string): void {
    this.timers.get(key)?.pause();
    this.timers.delete(key);
    super.close(key);
  }

  override clear(): void {
    for (const timer of this.timers.values()) timer.pause();
    this.timers.clear();
    super.clear();
  }

  /** While the reader hovers over or focuses the toasts (the region calls this). */
  override pauseAll(): void {
    this.paused = true;
    for (const timer of this.timers.values()) timer.pause();
    super.pauseAll();
  }

  override resumeAll(): void {
    this.paused = false;
    this.updateTimers();
    super.resumeAll();
  }

  /**
   * Runs the timers of the visible toasts that close on their own, and
   * stops those of toasts pushed out of view by newer ones, so a toast's
   * time only counts while it can be seen.
   */
  private updateTimers(): void {
    const visible = new Set<string>();
    for (const toast of this.visibleToasts) {
      visible.add(toast.key);
      const timeout = toastTimeout(toast.content.tone);
      if (timeout === null) continue;
      let timer = this.timers.get(toast.key);
      if (timer === undefined) {
        const { key } = toast;
        timer = new DismissTimer(() => this.close(key), timeout);
        this.timers.set(key, timer);
      }
      if (!this.paused) timer.resume();
    }
    for (const [key, timer] of this.timers) {
      if (!visible.has(key)) timer.pause();
    }
  }
}
