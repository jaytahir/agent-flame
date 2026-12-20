# Agent Flame

A small, faceless way to show what an AI assistant is doing. The flame holds its ground as its shape, color and rhythm change. A user can tell when a request needs their attention or when it’s safe to look away.

![Eight flames from idle through error](states.svg)

## Try it

Clone this repository. From its directory, run `python3 -m http.server 8000 --bind 127.0.0.1` and open [the demo](http://127.0.0.1:8000/demo.html). Choose a state or play through a sample request. The demo is local and uses no API keys.

## Add it to a page

Copy `index.mjs` and `motion.mjs` together into your project. Include `index.d.mts` for TypeScript. The renderer uses native SVG and has no runtime dependencies.

```html
<span id="flame" style="display:inline-block;width:46px;height:46px"></span>
<span id="status" role="status">Ready</span>
<script type="module">
  import { mountFlame } from "./index.mjs";

  const flame = mountFlame(document.querySelector("#flame"), "ready");
  const status = document.querySelector("#status");

  function update(state, label) {
    flame.setState(state);
    status.textContent = label;
  }

  // Call from your request and response handlers.
  update("thinking", "Preparing a reply…");
  // Call flame.destroy() when removing the component.
</script>
```

## Choosing a state

| State | When to use it | Visual cue |
| --- | --- | --- |
| `idle` | Conversation closed | Low orange flicker |
| `ready` | Conversation opened | Brief lift, taller flame |
| `typing` | User is composing | A more pronounced lean |
| `thinking` | Waiting for a reply | Narrow blue flame |
| `acting` | An approved action is running | Wide blue flame with a bright center |
| `approval` | Waiting for the user to decide | Steady amber, no sparks |
| `success` | A reply or result arrived | Gold flare |
| `error` | A request failed | Short red ember |

The caller controls every state. Show approval until the user chooses, and switch to success only after a response. Return to ready or idle when the feedback has served its purpose. Unknown states throw a `RangeError`. The exported `states` array lists the supported values.

The SVG is decorative. Always provide a visible label for important status updates and an accessible name for any button. The renderer respects Reduce Motion and pauses when hidden or outside the viewport. Call `destroy()` on unmount to release listeners and remove the SVG.

## How the motion works

An upward wave bends three layers of Bézier curves. The tips trail the wider part of the flame, and the base stays anchored. Transitions start from the current shape, even if the state changes mid-animation. The renderer targets 30 frames per second.

The shape draws on [NASA’s observations of buoyancy](https://www.nasa.gov/image-article/candle-flame-1g-vs-microgravity/). The palette draws on [the chemistry of blue and yellow flame regions](https://inchemistry.acs.org/atomic-news/shining-light-on-candles.html). Color also depends on fuel and oxygen. The colors here communicate activity and carry no temperature units.

## Development

Run `node --test flame.test.mjs` with Node 22 or later. Open the demo to check transitions on both backgrounds.

[MIT license](LICENSE)
