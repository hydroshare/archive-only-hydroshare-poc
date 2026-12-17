/** An IntersectionObserver that tests can drive: jsdom has none. */
export interface IObserverRecord {
  callback: IntersectionObserverCallback
  elements: Element[]
}

export const observers: IObserverRecord[] = []

export class IntersectionObserverStub {
  private record: IObserverRecord

  constructor(callback: IntersectionObserverCallback) {
    this.record = { callback, elements: [] }
    observers.push(this.record)
  }

  observe(element: Element) {
    this.record.elements.push(element)
  }

  unobserve(element: Element) {
    this.record.elements = this.record.elements.filter((e) => e !== element)
  }

  disconnect() {
    this.record.elements = []
  }
}

/** Reports that an element is now visible, to every observer that watches it. */
export function showElement(element: Element, ratio = 1) {
  for (const record of observers.filter((r) => r.elements.includes(element))) {
    const entry = { isIntersecting: true, intersectionRatio: ratio, target: element }
    record.callback([entry as IntersectionObserverEntry], {} as IntersectionObserver)
  }
}
