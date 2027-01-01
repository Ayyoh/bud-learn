import { configure } from "@testing-library/react";

// The first visit to a page loads its code, which takes longer than the usual second on a busy computer.
configure({ asyncUtilTimeout: 4000 });

// Missing in jsdom, which has no layout.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Element.prototype.scrollTo ??= () => {};
Element.prototype.scrollIntoView ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;
