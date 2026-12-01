import { vi } from 'vitest';

// Records each exit the route change plays (`route-exit.ts`), the text of the copy left fading out,
// and each block the entry raises (`screen-entry.ts`), read off their own calls.
export function recordExits() {
  const exits: string[] = [];
  const entered: string[] = [];
  const animate = Element.prototype.animate;
  const spy = vi
    .spyOn(Element.prototype, 'animate')
    .mockImplementation(function (this: Element, keyframes, options) {
      if (Array.isArray(keyframes) && keyframes.at(-1)?.opacity === 0) {
        exits.push(this.textContent ?? '');
      } else if (Array.isArray(keyframes) && keyframes[0]?.transform !== undefined) {
        entered.push(this.textContent ?? '');
      }
      return animate.call(this, keyframes, options);
    });
  return { exits, entered, restore: () => spy.mockRestore() };
}
