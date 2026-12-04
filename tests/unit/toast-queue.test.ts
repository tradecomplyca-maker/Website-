import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  MAX_VISIBLE_TOASTS,
  TOAST_TIMEOUT_MS,
  ToastQueue,
  toastTimeout,
  type ToastContent,
} from "@/components/ui/toast-queue";

// The toast queue (P0-12c, D-029): at most three toasts at once, newest
// first; success and info close on their own after TOAST_TIMEOUT_MS of time
// on screen, errors stay; time stops while the reader hovers over or
// focuses the toasts and while a toast waits out of view. The browser side
// (placement, announcements, the close button) is tested on /dev/ui.

const success: ToastContent = { tone: "success", title: "Draft saved" };
const info: ToastContent = { tone: "info", title: "Scan started" };
const error: ToastContent = {
  tone: "error",
  title: "Payout failed",
  description: "Check your bank details.",
};

function titles(queue: ToastQueue): string[] {
  return queue.visibleToasts.map((toast) => toast.content.title);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("toastTimeout", () => {
  it("closes success and info toasts on their own and keeps errors", () => {
    expect(toastTimeout("success")).toBe(TOAST_TIMEOUT_MS);
    expect(toastTimeout("info")).toBe(TOAST_TIMEOUT_MS);
    expect(toastTimeout("error")).toBeNull();
  });

  it("gives a reader at least five seconds", () => {
    expect(TOAST_TIMEOUT_MS).toBeGreaterThanOrEqual(5000);
  });
});

describe("ToastQueue", () => {
  it("shows at most three toasts, newest first", () => {
    const queue = new ToastQueue();
    for (const title of ["one", "two", "three", "four"]) {
      queue.add({ tone: "error", title });
    }
    expect(MAX_VISIBLE_TOASTS).toBe(3);
    expect(titles(queue)).toEqual(["four", "three", "two"]);
  });

  it("brings a waiting toast back when a visible one closes", () => {
    const queue = new ToastQueue();
    const first = queue.add({ tone: "error", title: "one" });
    queue.add({ tone: "error", title: "two" });
    queue.add({ tone: "error", title: "three" });
    const fourth = queue.add({ tone: "error", title: "four" });
    queue.close(fourth);
    expect(titles(queue)).toEqual(["three", "two", "one"]);
    queue.close(first);
    expect(titles(queue)).toEqual(["three", "two"]);
  });

  it("closes a success toast after its timeout, not before", () => {
    const queue = new ToastQueue();
    const onClose = vi.fn();
    queue.add(success, { onClose });
    vi.advanceTimersByTime(TOAST_TIMEOUT_MS - 1);
    expect(titles(queue)).toEqual(["Draft saved"]);
    expect(onClose).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(titles(queue)).toEqual([]);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("keeps an error until it is closed", () => {
    const queue = new ToastQueue();
    const key = queue.add(error);
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(titles(queue)).toEqual(["Payout failed"]);
    queue.close(key);
    expect(titles(queue)).toEqual([]);
  });

  it("ignores a timeout passed in options, so an error can't be set to vanish", () => {
    const queue = new ToastQueue();
    queue.add(error, { timeout: 1000 });
    queue.add(info, { timeout: 60 * 60 * 1000 });
    vi.advanceTimersByTime(TOAST_TIMEOUT_MS);
    expect(titles(queue)).toEqual(["Payout failed"]);
  });

  it("stops the time while paused and continues with what was left", () => {
    const queue = new ToastQueue();
    queue.add(success);
    vi.advanceTimersByTime(4000);
    queue.pauseAll();
    vi.advanceTimersByTime(60_000);
    expect(titles(queue)).toEqual(["Draft saved"]);
    queue.resumeAll();
    vi.advanceTimersByTime(TOAST_TIMEOUT_MS - 4000 - 1);
    expect(titles(queue)).toEqual(["Draft saved"]);
    vi.advanceTimersByTime(1);
    expect(titles(queue)).toEqual([]);
  });

  it("doesn't start the time of a toast that arrives while paused", () => {
    const queue = new ToastQueue();
    queue.pauseAll();
    queue.add(success);
    vi.advanceTimersByTime(TOAST_TIMEOUT_MS * 2);
    expect(titles(queue)).toEqual(["Draft saved"]);
    queue.resumeAll();
    vi.advanceTimersByTime(TOAST_TIMEOUT_MS);
    expect(titles(queue)).toEqual([]);
  });

  it("counts a toast's time only while it is in view", () => {
    const queue = new ToastQueue();
    queue.add(info);
    vi.advanceTimersByTime(1000);
    // Three errors push the info toast out of view for a minute.
    const errors = ["a", "b", "c"].map((title) =>
      queue.add({ tone: "error", title }),
    );
    expect(titles(queue)).not.toContain("Scan started");
    vi.advanceTimersByTime(60_000);
    const [newest] = errors;
    queue.close(newest ?? "");
    expect(titles(queue)).toContain("Scan started");
    // Back in view, it has the 5 seconds it had left.
    vi.advanceTimersByTime(TOAST_TIMEOUT_MS - 1000 - 1);
    expect(titles(queue)).toContain("Scan started");
    vi.advanceTimersByTime(1);
    expect(titles(queue)).not.toContain("Scan started");
  });

  it("closes each toast on its own schedule", () => {
    const queue = new ToastQueue();
    queue.add(success);
    vi.advanceTimersByTime(2000);
    queue.add(info);
    vi.advanceTimersByTime(TOAST_TIMEOUT_MS - 2000);
    expect(titles(queue)).toEqual(["Scan started"]);
    vi.advanceTimersByTime(2000);
    expect(titles(queue)).toEqual([]);
  });

  it("stops the timer of a toast closed by hand", () => {
    const queue = new ToastQueue();
    const onClose = vi.fn();
    const key = queue.add(success, { onClose });
    queue.close(key);
    vi.advanceTimersByTime(TOAST_TIMEOUT_MS * 2);
    expect(onClose).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does nothing when closing a key it doesn't hold, or the same key twice", () => {
    const queue = new ToastQueue();
    const key = queue.add(error);
    queue.close("not-a-key");
    expect(titles(queue)).toEqual(["Payout failed"]);
    queue.close(key);
    queue.close(key);
    expect(titles(queue)).toEqual([]);
  });

  it("clears every toast and timer", () => {
    const queue = new ToastQueue();
    queue.add(success);
    queue.add(error);
    queue.clear();
    expect(titles(queue)).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("refuses a toast with nothing to announce", () => {
    const queue = new ToastQueue();
    expect(() => queue.add({ tone: "info", title: " " })).toThrow(
      /toast title is empty/,
    );
    expect(() =>
      queue.add({ tone: "error", title: "Failed", description: "" }),
    ).toThrow(/toast description is empty/);
    expect(titles(queue)).toEqual([]);
  });
});
