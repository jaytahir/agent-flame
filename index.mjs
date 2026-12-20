import { createRenderer, profiles } from "./motion.mjs";

export const states = Object.freeze(Object.keys(profiles));

/** Mount a decorative flame. Give the parent control an accessible label. */
export function mountFlame(host, initial = "idle") {
  if (!states.includes(initial)) throw new RangeError("Unknown flame state");
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "display:block;width:100%;height:100%;pointer-events:none";
  const ctx = canvas.getContext("2d", {alpha:true});
  if (!ctx) {
    // No canvas support. Leave the host's static fallback in place.
    return { setState(next) {
      if (!states.includes(next)) throw new RangeError("Unknown flame state");
    }, destroy() {} };
  }
  host.appendChild(canvas);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let current = profiles[initial], from = current, state = initial;
  let visible = true, disposed = false, previous, phase = 0, raf = 0;
  let changed = -Infinity, startBurst = 0, burst = 0;
  let frame, draw, size = 0, limit = 256, costly = 0;

  function resize() {
    // Give small icons a supersampled silhouette even on standard displays.
    const width = host.clientWidth;
    const next = width ? Math.min(limit, Math.ceil(width*Math.max(2,window.devicePixelRatio || 1))) : 0;
    if (next === size) return;
    size = next;
    if (!size) return;
    canvas.width = canvas.height = size;
    frame = ctx.createImageData(size, size);
    draw = createRenderer(size);
  }

  function paint(elapsed = 0) {
    draw(frame.data, current, phase, burst, elapsed ? Math.exp(-elapsed/21) : 0);
    ctx.putImageData(frame, 0, 0);
  }

  function tick(now) {
    if (disposed || !visible || document.hidden || !size || reduced.matches) return;
    const elapsed = previous === undefined ? 0 : now - previous;
    if (elapsed >= 14 || previous === undefined) {
      phase += Math.min(elapsed, 50) * .001 * current[2];
      previous = now;
      const age = Math.max(0, now - changed);
      const progress = Math.min(1, age/425);
      const blend = progress*progress*(3-2*progress);
      current = progress === 1 ? profiles[state] :
        from.map((v,i) => v + (profiles[state][i]-v)*blend);
      const lift = state === "ready" || state === "success" || state === "acting";
      burst = startBurst*(1-blend) + (lift ? Math.sin(Math.PI*progress) : 0);
      const begin = performance.now();
      paint(elapsed);
      // Trade resolution for frame time on slower devices.
      if (size > 64 && performance.now()-begin > 5) {
        if (++costly >= 6) {
          limit = Math.max(64, Math.floor(size*.78));
          costly = 0;
          resize();
          paint();
        }
      } else costly = Math.max(0, costly-1);
    }
    raf = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(raf);
    previous = undefined;
    if (disposed || document.hidden || !visible) return;
    resize();
    if (!size) return;
    if (reduced.matches) {
      current = profiles[state];
      changed = -Infinity;
      burst = phase = 0;
      paint();
    } else tick(performance.now());
  }
  const intersection = typeof IntersectionObserver === "undefined" ? null :
    new IntersectionObserver(([entry]) => {
      if (entry && visible !== entry.isIntersecting) {
        visible = entry.isIntersecting;
        sync();
      }
    });
  const dimensions = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(sync);
  intersection?.observe(host);
  dimensions?.observe(host);
  reduced.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  sync();
  return {
    setState(next) {
      if (!states.includes(next)) throw new RangeError("Unknown flame state");
      if (disposed || state === next) return;
      from = current;
      state = next;
      startBurst = burst;
      changed = performance.now();
      if (reduced.matches) sync();
    },
    destroy() {
      disposed = true;
      cancelAnimationFrame(raf);
      intersection?.disconnect();
      dimensions?.disconnect();
      reduced.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      canvas.remove();
    },
  };
}
