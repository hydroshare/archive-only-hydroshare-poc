/** Space left above a section when scrolling to it. */
const SCROLL_MARGIN = 16

/** The distance of an element from the top of the page. */
export function elementTop(element: Element): number {
  return element.getBoundingClientRect().top + window.scrollY
}

/**
 * Scrolls smoothly to the element a CSS selector (for example `#overview`) finds.
 * @returns false when the page has no such element
 */
export function scrollToSection(selector: string): boolean {
  const element = document.querySelector(selector)
  if (!element) {
    return false
  }
  window.scrollTo({ top: elementTop(element) - SCROLL_MARGIN, behavior: 'smooth' })
  return true
}
