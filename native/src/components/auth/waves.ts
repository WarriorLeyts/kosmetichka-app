// Offline canvas for the decorative layer only. No form data or network access.
// Keep the drawing loop identical to AuthShell.web (checked by waves.test).
export function waveHtml(dark: boolean, reduce: boolean, sky: number) {
  return `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
  <style>body{margin:0;overflow:hidden;height:100vh;${dark ? "background: radial-gradient(ellipse at 100% 20%, #ef419a, transparent 42%), radial-gradient(ellipse at 0 15%, #912aff, transparent 54%), linear-gradient(160deg, #451384, #200d34 66%, #4a1150);" : "background: radial-gradient(ellipse at 100% 0%, #e0cafe, transparent 49%), radial-gradient(ellipse at 0 38%, #ffe4f2, transparent 42%), linear-gradient(#fff, #f8f3ff 78%, #f0e2fd);"}}canvas{display:block;width:100vw;height:${sky}px}</style>
  <canvas width="1080" height="990"></canvas><script>
    const dark = ${dark}, reduce = ${reduce};
    const ctx = document.querySelector('canvas').getContext('2d');
    const strands = Array.from({ length: 181 }, (_, line) => {
      const t = line / 180;
      return { t, alpha: (dark ? .036 : .095) + .47 * (1 - t) ** 24 };
    });
    let frame = 0;
    let last = -Infinity;
    const draw = (time) => {
      if (!reduce) frame = requestAnimationFrame(draw);
      if (time - last < 32) return;
      last = time;
      const a = time * Math.PI / 5000;
      const { sin } = Math;
      ctx.setTransform(3, 0, 0, 3, 0, 0);
      ctx.clearRect(0, 0, 360, 330);
      ctx.globalCompositeOperation = dark ? "screen" : "source-over";
      // Three translucent ribbons, each drawn from the same curves as the preview.
      for (let k = 0; k < 3; k++) {
        const u = a + k * 1.65;
        const shift = 42 * sin(u);
        const gradient = ctx.createLinearGradient(-45 + shift, 0, 400 + shift, 135);
        ["#8d30ff", "#ff8ccb", "#9546ec", "#ff53a3"].forEach((color, i) => gradient.addColorStop(i / 3, color));
        ctx.strokeStyle = gradient;
        ctx.lineWidth = 1.2;
        const start = 75 + k * 46;
        const rise = 21 * sin(u);
        const x1 = 100 + 27 * sin(a);
        const x2 = 211 + 26 * sin(u - 1);
        const end = 23 * sin(u - 4.7);
        for (const { t, alpha } of strands) {
          ctx.beginPath();
          ctx.moveTo(-20, start + 90 * t + rise);
          ctx.bezierCurveTo(
            x1, 265 - k * 66 - 94 * t + 48 * sin(u - 1.6 + t),
            x2, 5 + k * 130 + 125 * t + 50 * sin(u - 3.1 + t * .7),
            385, 132 - k * 39 + 135 * t + end
          );
          ctx.globalAlpha = alpha;
          ctx.stroke();
        }
      }
    };
    draw(0);
  </script>`;
}
