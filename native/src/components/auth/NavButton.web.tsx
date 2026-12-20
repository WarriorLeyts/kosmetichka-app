import { useRef, type ButtonHTMLAttributes } from "react";
import { navigateAfterPress, withPress } from "../../pressNavigation";

/** Keep the pressed state until navigation, even when a tap lasts only one frame. */
export function NavButton({ onClick, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  const start = useRef<number | null>(null);
  return <button {...props}
    onPointerDown={event => {
      if (event.button === 0) start.current = Date.now();
    }}
    onPointerCancel={() => { start.current = null; }}
    onClick={event => {
      const button = event.currentTarget;
      const time = event.detail && !matchMedia("(prefers-reduced-motion: reduce)").matches ? start.current : null;
      start.current = null;
      button.dataset.navigating = "true";
      withPress(time, () => navigateAfterPress(() => {
        if (button.isConnected && !button.disabled) onClick?.(event);
      }));
      setTimeout(() => { delete button.dataset.navigating; }, 120);
    }}
  />;
}
