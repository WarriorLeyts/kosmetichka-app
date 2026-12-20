// Only synchronous navigation requested by a confirmed press uses this deadline.
// Network callbacks, redirects, keyboard activation and cart mutations stay immediate.
export const PRESS_MS = 80;
export const NAV_MS = 120;
let deadline = 0;
let pending: ReturnType<typeof setTimeout> | undefined;

export function withPress(start: number | null, action: () => void) {
  const previous = deadline;
  deadline = start === null ? 0 : start + NAV_MS;
  try {
    action();
  } finally {
    deadline = previous;
  }
}

export function navigateAfterPress(action: () => void) {
  if (pending !== undefined) {
    if (deadline) return; // Don't stack routes on a rapid double tap.
    clearTimeout(pending);
    pending = undefined;
  }
  const remaining = deadline - Date.now();
  if (remaining <= 0) return action();
  pending = setTimeout(() => {
    pending = undefined;
    action();
  }, Math.min(remaining, NAV_MS));
}
