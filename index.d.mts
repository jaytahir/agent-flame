export const states: readonly ["idle", "ready", "typing", "thinking", "acting", "approval", "success", "error"];
export type FlameState = (typeof states)[number];
export function mountFlame(host: HTMLElement, initial?: FlameState): {
  setState(next: FlameState): void;
  destroy(): void;
};
