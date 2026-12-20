import { frame, profiles } from "./motion.mjs";

export const states = Object.freeze(Object.keys(profiles));
let serial = 0;

function mix(a, b, f) {
  if (a === b || f >= 1) return b;
  if (typeof a === "number") return a + (b - a) * f;
  const channel = (color, i) => parseInt(color.slice(i, i + 2), 16);
  return "#" + [1, 3, 5].map(i =>
    Math.round(mix(channel(a, i), channel(b, i), f)).toString(16).padStart(2, "0")
  ).join("");
}

function drawFlame(host) {
  const add = (parent, name, attrs = {}) => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    parent.appendChild(el);
    return el;
  };
  const svg = add(host, "svg", {viewBox:"0 0 48 48", width:"100%", height:"100%",
    "aria-hidden":"true", focusable:"false", display:"block"});
  const id = "agent-flame-" + ++serial;
  const defs = add(svg, "defs");
  const outer = add(defs, "linearGradient", {id, x2:0, y2:1});
  const tip = add(outer, "stop", {offset:0});
  const mid = add(outer, "stop", {offset:.62});
  const base = add(outer, "stop", {offset:1, "stop-color":"#ffcc37"});
  const veil = add(defs, "linearGradient", {id:id+"-veil", x2:0, y2:1});
  add(veil, "stop", {offset:.6, "stop-color":"#33baff", "stop-opacity":0});
  add(veil, "stop", {offset:1, "stop-color":"#286dff"});
  const body = add(svg, "g");
  const skin = add(body, "path", {fill:"url(#"+id+")"});
  const edge = add(body, "use", {href:"#"+id+"-shape", fill:"url(#"+id+"-veil)"});
  // A separate contour lets the veil have an independent fill.
  const shape = add(defs, "path", {id:id+"-shape"});
  const core = add(body, "path");
  const light = add(body, "path", {fill:"#fffde3"});
  const motes = [0,1,2].map(() => add(body, "circle"));
  function paint(profile, t, burst) {
    const f = frame(profile, t, burst);
    body.setAttribute("transform", f.transform);
    skin.setAttribute("d", f.outer);
    shape.setAttribute("d", f.outer);
    tip.setAttribute("stop-color", profile[6]);
    mid.setAttribute("stop-color", profile[7]);
    base.setAttribute("stop-color", profile[8]);
    edge.setAttribute("opacity", f.veil);
    core.setAttribute("d", f.inner);
    core.setAttribute("fill", profile[8]);
    light.setAttribute("d", f.light);
    f.motes.forEach(([cx,cy,r,opacity], i) => {
      const dot = motes[i];
      dot.setAttribute("fill", profile[7]);
      dot.setAttribute("cx", cx);
      dot.setAttribute("cy", cy);
      dot.setAttribute("r", r);
      dot.setAttribute("opacity", opacity);
    });
  }
  return {svg, paint};
}

/** Mount a decorative indicator. Pair it with a text label in the host UI. */
export function mountFlame(host, initial = "idle") {
  if (!states.includes(initial)) throw new RangeError("Unknown flame state");
  const {svg, paint} = drawFlame(host);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let state = initial, current = profiles[state], from = current;
  let phase = 0, previous = 0, changed = -Infinity, raf = 0;
  let visible = true, disposed = false;

  function tick(now) {
    const elapsed = now - previous;
    if (elapsed >= 1000/30 - 1 || !previous) {
      if (previous) phase += Math.min(elapsed, 75) * .001 * current[2];
      previous = now;
      const age = Math.max(0, now - changed);
      const amount = 1 - Math.max(0, 1 - age/370) ** 3;
      current = amount === 1 ? profiles[state] : from.map((v,i) => mix(v, profiles[state][i], amount));
      const burst = state === "ready" || state === "success" || state === "acting"
        ? Math.sin(Math.PI * Math.min(1, age/480)) : 0;
      paint(current, phase, burst);
    }
    raf = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(raf);
    previous = 0;
    if (disposed) return;
    if (reduced.matches || document.hidden || !visible) {
      current = profiles[state];
      changed = -Infinity;
      paint(current, 0, 0);
    } else {
      tick(performance.now());
    }
  }
  const observer = typeof IntersectionObserver === "undefined" ? null :
    new IntersectionObserver(([entry]) => {
      if (entry && visible !== entry.isIntersecting) {
        visible = entry.isIntersecting;
        sync();
      }
    });
  observer?.observe(svg);
  reduced.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  sync();
  return {
    setState(next) {
      if (!states.includes(next)) throw new RangeError("Unknown flame state");
      if (disposed || state === next) return;
      from = current;
      state = next;
      changed = performance.now();
      if (reduced.matches || document.hidden || !visible) sync();
    },
    destroy() {
      disposed = true;
      cancelAnimationFrame(raf);
      observer?.disconnect();
      reduced.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      svg.remove();
    },
  };
}
