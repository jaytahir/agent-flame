import test from "node:test";
import assert from "node:assert/strict";
import { mountFlame, states } from "./index.mjs";
import { createRenderer, profiles } from "./motion.mjs";

const n = 72;
function render(state, time = 0, burst = 0) {
  const pixels = new Uint8ClampedArray(n*n*4);
  createRenderer(n)(pixels, profiles[state], time, burst);
  return pixels;
}

test("each state has a distinct silhouette even with motion disabled", () => {
  assert.equal(states.length, 8);
  const masks = states.map(s => render(s).filter((_,i) => i%4 === 3).join(","));
  assert.equal(new Set(masks).size, states.length);
  assert.deepEqual(render("ready"), render("ready"));
});

test("the foot stays anchored with a transparent border as the fire evolves", () => {
  for (const name of states) {
    for (const t of [0,.37,1.86,8.04,52.11]) {
      const image = render(name, t, .8);
      for (let i=0; i<n; i++) {
        for (const idx of [i,i*n,(i+1)*n-1,n*(n-1)+i]) assert.equal(image[idx*4+3],0);
      }
      assert.ok(image[((n-9)*n+n/2)*4+3] > 200);
      assert.notDeepEqual(image, render(name,t+.1));
    }
  }
});

test("hidden and reduced motion states stop rendering, transitions settle and dispose", t => {
  const media = Object.assign(new EventTarget(), {matches:true});
  const doc = Object.assign(new EventTarget(), {hidden:false});
  const frames = new Map();
  let paints = 0;
  let id = 0, shown, observer, disconnected = false;
  const canvas = {
    style:{}, setAttribute(name, value){ this[name]=value; },
    getContext(){ return {
      createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},
      putImageData({data}){paints++; shown = data.slice();}
    }; },
    remove(){this.removed=true;}
  };
  doc.createElement = name => { assert.equal(name, "canvas"); return canvas; };
  const globals = {
    document:doc, window:{matchMedia:() => media,devicePixelRatio:2},
    IntersectionObserver: class {
      constructor(callback) { observer=callback; }
      observe() {}
      disconnect() {disconnected=true;}
    },
    requestAnimationFrame(fn) { frames.set(++id, fn); return id; },
    cancelAnimationFrame(handle) { frames.delete(handle); }
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, {value, configurable:true});
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  assert.throws(() => mountFlame(null, "constructor"), RangeError);
  const host = {clientWidth:n/2, appendChild(el){ assert.equal(el,canvas); }};
  const flame = mountFlame(host);
  assert.equal(canvas["aria-hidden"], "true");
  assert.equal(frames.size, 0);
  assert.deepEqual(shown, render("idle"));
  flame.setState("approval");
  assert.deepEqual(shown, render("approval"));
  assert.throws(() => flame.setState("unknown"), RangeError);
  media.matches = false;
  media.dispatchEvent(new Event("change"));
  assert.equal(frames.size, 1);
  const advance = now => {
    const [[key, fn]] = frames;
    frames.delete(key);
    fn(now);
  };
  const start = performance.now();
  const baseline = paints;
  // Each high-refresh frame should paint exactly once, even during a resize.
  for (let i=1;i<=8;i++) advance(start + i*1000/120);
  assert.equal(paints - baseline,8);
  flame.setState("thinking");
  advance(start+80);
  flame.setState("acting");
  flame.setState("success");
  advance(start+680);
  assert.notDeepEqual(shown,render("approval"));
  observer([{isIntersecting:false}]);
  assert.equal(frames.size,0);
  observer([{isIntersecting:true}]);
  assert.equal(frames.size,1);
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(frames.size, 0);
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(frames.size, 1);
  media.matches = true;
  media.dispatchEvent(new Event("change"));
  assert.deepEqual(shown, render("success"));
  flame.destroy();
  media.dispatchEvent(new Event("change"));
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(frames.size, 0);
  assert.ok(canvas.removed && disconnected);
});

test("without a canvas the host keeps its static fallback", t => {
  const old = Object.getOwnPropertyDescriptor(globalThis,"document");
  t.after(() => old ? Object.defineProperty(globalThis,"document",old) : delete globalThis.document);
  globalThis.document = {createElement:() => ({style:{},setAttribute(){},getContext:()=>null})};
  const flame = mountFlame({});
  flame.setState("success");
  assert.throws(()=>flame.setState("bad"), RangeError);
  flame.destroy();
});

test("idle wisps move continuously without sharp opacity jumps", () => {
  const frame = new Uint8ClampedArray(n*n*4);
  const draw = createRenderer(n);
  const previous = frame.slice();
  const changes = [];
  for (let i=0; i<144; i++) {
    draw(frame, profiles.idle, i*profiles.idle[2]/60, 0, i ? Math.exp(-1000/60/44) : 0);
    if (i) {
      let change = 0;
      for (let j=3; j<frame.length; j+=4) change += Math.abs(frame[j]-previous[j]);
      changes.push(change/(n*n));
    }
    previous.set(frame);
  }
  const sorted = changes.sort((a,b)=>a-b);
  assert.ok(sorted[0] > .1, "motion is continuous");
  assert.ok(sorted[Math.floor(sorted.length*.95)] < 1.6, "95th percentile opacity step");
});
