const isScrollable = (el: HTMLElement): boolean => {
  const { overflowY } = window.getComputedStyle(el);
  return (
    (overflowY === "auto" || overflowY === "scroll") &&
    el.scrollHeight > el.clientHeight
  );
};

const findScrollParent = (el: HTMLElement): HTMLElement | null => {
  let node = el.parentElement;
  while (node && node !== document.body) {
    if (isScrollable(node)) return node;
    node = node.parentElement;
  }
  return null;
};

/**
 * Scrolls the nearest scrollable ancestor (the drawer body on phones, the
 * capped box on desktop) so the START of `el` is in view. Sets scrollTop
 * directly rather than calling scrollIntoView, which is unreliable through a
 * transformed drawer on iOS.
 */
export const scrollToItemStart = (el: HTMLElement | null, margin = 12): void => {
  if (!el || typeof window === "undefined") return;
  const container = findScrollParent(el);
  if (!container) {
    if (typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "start", behavior: "auto" });
    }
    return;
  }
  const offset =
    el.getBoundingClientRect().top -
    container.getBoundingClientRect().top +
    container.scrollTop;
  container.scrollTop = Math.max(0, offset - margin);
};
