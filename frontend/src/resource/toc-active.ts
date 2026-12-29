// Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
// discovery-atlas/frontend/src/components/base/toc-active.ts, 6016-dedicated-landing-page 670ce676d.

export interface TocOffset {
  to: string
  offsetTop: number
}

/** The section sitting lowest on the page while still at or above the band. */
export function pickActiveSection(offsets: TocOffset[], band: number): string {
  let active = ''
  let best = -Infinity

  for (const { to, offsetTop } of offsets) {
    if (offsetTop <= band && offsetTop > best) {
      best = offsetTop
      active = to
    }
  }

  return active
}
