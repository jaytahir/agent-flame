import test from "node:test";
import assert from "node:assert/strict";
import { mountFlame, states } from "./index.mjs";
import { frame, profiles } from "./motion.mjs";

test("each state has a distinct silhouette even with motion disabled", () => {
  assert.equal(states.length, 8);
  assert.equal(new Set(states.map(s => frame(profiles[s], 0).transform)).size, states.length);
});

test("the foot stays anchored as each layer evolves", () => {
  for (const name of states) {
    const profile = profiles[name];
    const start = frame(profile, 0);
    for (let i = 1; i <= 240; i++) {
      const f = frame(profile, i / 15, i % 2);
      assert.match(f.outer, /^M24 46 .*24 46Z$/s);
      for (const key of ["outer", "inner", "light"]) {
        assert.notEqual(f[key], start[key]);
        assert.doesNotMatch(f[key], /NaN|Infinity|undefined/);
      }
      for (const [x,y,r,opacity] of f.motes) {
        assert.ok(x > 0 && x < 48 && y > 0 && y < 48 && r > 0);
        assert.ok(opacity >= 0 && opacity <= 1);
      }
    }
  }
});

test("unknown states cannot be mounted", () => {
  assert.throws(() => mountFlame(null, "constructor"), RangeError);
});

test("rapid changes, reduced motion, tab visibility and disposal", t => {
  class Element {
    attrs = {};
    children = [];
    appendChild(el) { this.children.push(el); }
    setAttribute(key, value) { this.attrs[key] = String(value); }
    remove() { this.removed = true; }
  }
  const media = Object.assign(new EventTarget(), {matches:true});
  const doc = Object.assign(new EventTarget(), {hidden:false, createElementNS:() => new Element()});
  const frames = new Map();
  let id = 0;
  const globals = {
    document:doc, window:{matchMedia:() => media},
    requestAnimationFrame(fn) { frames.set(++id, fn); return id; },
    cancelAnimationFrame(handle) { frames.delete(handle); }
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, {value, configurable:true});
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const host = new Element();
  const flame = mountFlame(host);
  const [svg] = host.children;
  assert.equal(svg.attrs["aria-hidden"], "true");
  assert.equal(frames.size, 0);
  const body = svg.children[1];
  flame.setState("approval");
  assert.equal(body.attrs.transform, frame(profiles.approval, 0).transform);
  assert.throws(() => flame.setState("unknown"), RangeError);
  media.matches = false;
  media.dispatchEvent(new Event("change"));
  assert.equal(frames.size, 1);
  const advance = now => {
    const [[key, fn]] = frames;
    frames.delete(key);
    fn(now);
  };
  flame.setState("thinking");
  advance(performance.now() + 80);
  flame.setState("acting");
  flame.setState("success");
  advance(performance.now() + 680);
  assert.equal(body.children[2].attrs.fill, profiles.success[8]);
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(frames.size, 0);
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(frames.size, 1);
  flame.destroy();
  media.dispatchEvent(new Event("change"));
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(frames.size, 0);
  assert.ok(svg.removed);
});
