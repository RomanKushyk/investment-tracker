// jsdom has neither Web Animations nor `matchMedia`, and the screen entry reads both on every route;
// any other query still throws here, so a test that needs one stubs it. jsdom's key has no value.
if (typeof Element !== 'undefined' && typeof (Element.prototype as Partial<Element>).animate !== 'function') {
  Object.defineProperty(Element.prototype, 'animate', {
    value: () => ({ cancel() {}, finished: Promise.resolve() }) as unknown as Animation,
    configurable: true,
    writable: true,
  });
}
if (
  typeof Element !== 'undefined' &&
  typeof (Element.prototype as Partial<Element>).getAnimations !== 'function'
) {
  Object.defineProperty(Element.prototype, 'getAnimations', {
    value: () => [],
    configurable: true,
    writable: true,
  });
}
if (typeof window !== 'undefined' && typeof (window as Partial<Window>).matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    value: (media: string) => {
      if (media !== '(prefers-reduced-motion: reduce)') {
        throw new Error(`matchMedia('${media}') has no stub in this test`);
      }
      return {
        matches: false,
        media,
        onchange: null,
        addEventListener() {},
        removeEventListener() {},
        addListener() {},
        removeListener() {},
        dispatchEvent: () => false,
      };
    },
    configurable: true,
    writable: true,
  });
}
