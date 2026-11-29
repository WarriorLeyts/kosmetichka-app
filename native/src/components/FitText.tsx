import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Platform, StyleSheet, Text, type TextProps } from "react-native";

type Props = TextProps & { minimumFontScale?: number; children?: React.ReactNode };

/**
 * One line of text that gets smaller to fit instead of being cut with «…» (prices, sums, buttons).
 * Phones: the system's adjustsFontSizeToFit. Browser (the site): react-native-web ignores that prop,
 * so the font is reduced until the text fits its box (scrollWidth ≤ clientWidth), down to minimumFontScale.
 */
function FitTextNative({ minimumFontScale = 0.5, ...rest }: Props) {
  return <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={minimumFontScale} {...rest} />;
}

function textOf(children: React.ReactNode): string {
  if (children == null || typeof children === "boolean") return "";
  if (typeof children === "string" || typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map(textOf).join("");
  return "";
}

function FitTextWeb({ minimumFontScale = 0.5, style, onLayout, children, ...rest }: Props) {
  const base = Number(StyleSheet.flatten(style)?.fontSize ?? 14);
  const [size, setSize] = useState(base);
  const ref = useRef<HTMLElement | null>(null);
  const [tick, setTick] = useState(0);
  const lastWidth = useRef(0);
  const [check, setCheck] = useState(0);
  const text = textOf(children);

  useEffect(() => {
    const fonts = (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts;
    fonts?.ready.then(() => setTick((t) => t + 1)).catch(() => {});
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const min = base * minimumFontScale;
    // Measure at the requested size each time. A separate passive effect resetting the size
    // can overwrite the first layout's fitted value, leaving a long price cut off on the web.
    const box = el.getBoundingClientRect().width;
    let natural = 0;
    try {
      const cs = getComputedStyle(el);
      const probe = document.createElement("span");
      probe.textContent = el.textContent ?? "";
      probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre;left:-9999px;top:0";
      probe.style.font = cs.font;
      probe.style.fontSize = `${base}px`;
      probe.style.letterSpacing = cs.letterSpacing;
      probe.style.fontVariantNumeric = cs.fontVariantNumeric;
      document.body.appendChild(probe);
      natural = probe.getBoundingClientRect().width;
      probe.remove();
    } catch {
      natural = el.scrollWidth * (base / size);
    }
    if (box > 0 && natural > 0) {
      const next = natural > box + 0.1 ? Math.max(min, Math.floor(base * (box / natural) * 0.98 * 4) / 4) : base;
      if (Math.abs(next - size) > 0.1) setSize(next);
    }
  }, [size, base, minimumFontScale, text, tick, check]);

  return (
    <Text
      {...rest}
      ref={ref as never}
      numberOfLines={1}
      style={[style, { fontSize: size }]}
      onLayout={(e) => {
        onLayout?.(e);
        // the box getting narrower because the text shrank must not restart from the full size — that would loop
        const w = Math.round(e.nativeEvent.layout.width);
        const was = lastWidth.current;
        lastWidth.current = w;
        if (Math.abs(w - was) <= 1) return;
        if (was && w > was && size < base) setTick((t) => t + 1); // more room → from the full size again
        else setCheck((x) => x + 1); // first real width / less room → fit
      }}
    >
      {children}
    </Text>
  );
}

export const FitText = Platform.OS === "web" ? FitTextWeb : FitTextNative;
