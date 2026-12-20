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
  let frame, draw, size = 0, limit = 180, costly = 0, budget = 5;

  function resize(width = host.clientWidth) {
    // Give small icons a supersampled silhouette even on standard displays.
    const next = width ? Math.min(limit, Math.ceil(width*Math.max(2,window.devicePixelRatio || 1))) : 0;
    if (next === size) return;
    size = next;
    if (!size) return;
    canvas.width = canvas.height = size;
    frame = ctx.createImageData(size, size);
    draw = createRenderer(size);
  }

  function paint(elapsed = 0) {
    draw(frame.data, current, phase, burst, elapsed ? Math.exp(-elapsed/44) : 0);
    ctx.putImageData(frame, 0, 0);
  }

  function tick(now) {
    if (disposed || !visible || document.hidden || !size || reduced.matches) return;
    // Paint on each display refresh. A fixed interval gate skips frames on
    // 90/120 Hz panels and amplifies small timing variations on 60 Hz panels.
    const elapsed = previous === undefined ? 0 : now - previous;
    if (elapsed > 0 || previous === undefined) {
      previous = now;
      // Bound the distance travelled after a stall, including during a lift.
      if (size > limit) resize(size);
      const dt = Math.min(elapsed, 34);
      phase += dt * .001 * current[2];
      const progress = Math.max(0, Math.min(1, (now - changed)/540));
      const blend = progress*progress*(3-2*progress);
      current = progress === 1 ? profiles[state] :
        from.map((v,i) => v + (profiles[state][i]-v)*blend);
      const lift = state === "ready" || state === "success" || state === "acting";
      burst = startBurst*(1-blend) + (lift ? Math.sin(Math.PI*blend) : 0);
      const begin = performance.now();
      paint(dt);
      // Reduce resolution only after sustained pressure. Defer the resize
      // until the next paint so an expensive frame never draws twice.
      if (elapsed >= 6) budget = Math.min(budget, .43*elapsed);
      if (size > 64 && performance.now()-begin > budget) {
        if (++costly >= 5) {
          limit = Math.max(64, Math.floor(size*.83));
          costly = 0;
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
  const dimensions = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
    const before = size;
    resize();
    if (size !== before) sync();
  });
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
