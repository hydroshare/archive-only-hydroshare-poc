import { describe, expect, it } from 'vitest'
import { contentTypeLogos, sharingStatusIcons, sharingStatusOptions } from '../src/constants'

/** The names of the image files in public/img. */
const files = Object.keys(import.meta.glob('../public/img/*.png')).map((path) =>
  path.replace('../public', ''),
)

describe('images', () => {
  const paths = [
    ...Object.values(contentTypeLogos),
    ...Object.values(sharingStatusIcons),
    ...sharingStatusOptions.map((option) => option.icon),
  ]

  it('finds the image files', () => {
    expect(files.length).toBeGreaterThan(0)
  })

  it.each([...new Set(paths)])('has the file for %s', (path) => {
    expect(files).toContain(path)
  })
})
