// Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
// `licenseBadgeUrl` in discovery-atlas/frontend/src/components/landing-page/landing-page.vue,
// 6016-dedicated-landing-page 670ce676d. The badges are in public/img/cc-badges.

const PREFIX = 'This resource is shared under the Creative Commons'

/** The badge file for each license statement HydroShare writes. */
const BADGES: Record<string, string> = {
  [`${PREFIX} Attribution CC BY.`]: 'CC-BY.png',
  [`${PREFIX} Attribution-ShareAlike CC BY-SA.`]: 'CC-BY-SA.png',
  [`${PREFIX} Attribution-NoDerivs CC BY-ND.`]: 'CC-BY-ND.png',
  [`${PREFIX} Attribution-NoCommercial-ShareAlike CC BY-NC-SA.`]: 'CC-BY-NC-SA.png',
  [`${PREFIX} Attribution-NoCommercial CC BY-NC.`]: 'CC-BY-NC.png',
  [`${PREFIX} Attribution-NoCommercial-NoDerivs CC BY-NC-ND.`]: 'CC-BY-NC-ND.png',
}

/** The badge image for a license statement (the license `name`), or undefined when there is none. */
export function getLicenseBadge(statement: string | null | undefined): string | undefined {
  const file = BADGES[(statement ?? '').trim()]
  return file ? `/img/cc-badges/${file}` : undefined
}
