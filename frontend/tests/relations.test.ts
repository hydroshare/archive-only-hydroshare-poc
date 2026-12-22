import { describe, expect, it } from 'vitest'
import { findVersionLinks, parseResourceId } from '../src/resource/relations'

const ID = '582060f00f6b443bb26e896426d9f62a'

describe('parseResourceId', () => {
  it.each([
    `http://www.hydroshare.org/resource/${ID}`,
    `https://www.hydroshare.org/resource/${ID}/`,
    `https://beta.hydroshare.org/resource/${ID}`,
    `https://hydroshare.org/resource/${ID}`,
    `http://www.hydroshare.org/resource/${ID}/data/contents/file.csv`,
    `https://www.hydroshare.org/resource/${ID}?tab=files`,
    `  https://www.hydroshare.org/resource/${ID}  `,
  ])('reads the id from the HydroShare address %s', (url) => {
    expect(parseResourceId(url)).toBe(ID)
  })

  it.each([
    `https://doi.org/10.4211/hs.${ID}`,
    `http://doi.org/10.4211/hs.${ID}`,
    `https://dx.doi.org/10.4211/hs.${ID}`,
    `https://doi.org/10.4211/hs.${ID}/`,
    `doi:10.4211/hs.${ID}`,
    `10.4211/hs.${ID}`,
  ])('reads the id from the DOI %s', (url) => {
    expect(parseResourceId(url)).toBe(ID)
  })

  it('lowercases the id', () => {
    expect(parseResourceId(`https://doi.org/10.4211/HS.${ID.toUpperCase()}`)).toBe(ID)
  })

  it.each([
    null,
    undefined,
    '',
    'http://pubs.water.usgs.gov/ofr20051327',
    'https://doi.org/10.1000/xyz123',
    'https://doi.org/10.4211/hs.not-an-id',
    `https://www.hydroshare.org/resource/${ID.slice(0, 31)}`,
    `https://www.hydroshare.org/resource/${ID}0`,
    `https://example.org/resource/${ID}`,
    `https://hydroshare.org.example.org/resource/${ID}`,
    `https://example.org/?next=https://www.hydroshare.org/resource/${ID}`,
    `https://doi.org/10.4211/hs.${ID}/extra`,
  ])('returns null for %s', (url) => {
    expect(parseResourceId(url)).toBeNull()
  })
})

describe('findVersionLinks', () => {
  const NEWER = 'ffffffffffffffffffffffffffffffff'
  const OLDER = '11111111111111111111111111111111'

  it('finds a newer version given as a HydroShare address', () => {
    const links = findVersionLinks([
      { name: 'The content of this resource references', url: 'http://pubs.water.usgs.gov/x' },
      {
        name: 'This resource has been replaced by a newer version',
        url: `http://www.hydroshare.org/resource/${NEWER}`,
      },
    ])
    expect(links.replacedBy).toEqual({
      url: `http://www.hydroshare.org/resource/${NEWER}`,
      resourceId: NEWER,
    })
    expect(links.versionOf).toBeNull()
  })

  it('finds an older version given as a DOI', () => {
    const links = findVersionLinks([
      {
        name: 'This resource updates and replaces a previous version',
        url: `https://doi.org/10.4211/hs.${OLDER}`,
      },
    ])
    expect(links.versionOf).toEqual({
      url: `https://doi.org/10.4211/hs.${OLDER}`,
      resourceId: OLDER,
    })
    expect(links.replacedBy).toBeNull()
  })

  it('finds both', () => {
    const links = findVersionLinks([
      {
        name: 'This resource has been replaced by a newer version',
        url: `doi:10.4211/hs.${NEWER}`,
      },
      {
        name: 'This resource updates and replaces a previous version',
        url: `https://www.hydroshare.org/resource/${OLDER}`,
      },
    ])
    expect(links.replacedBy?.resourceId).toBe(NEWER)
    expect(links.versionOf?.resourceId).toBe(OLDER)
  })

  it('ignores the case and spacing of the label', () => {
    const links = findVersionLinks([
      {
        name: '  this resource HAS BEEN replaced by a newer version ',
        url: `https://www.hydroshare.org/resource/${NEWER}`,
      },
    ])
    expect(links.replacedBy?.resourceId).toBe(NEWER)
  })

  it('keeps the original URL when no resource id can be read from it', () => {
    const links = findVersionLinks([
      {
        name: 'This resource has been replaced by a newer version',
        url: 'https://example.org/somewhere',
      },
    ])
    expect(links.replacedBy).toEqual({ url: 'https://example.org/somewhere', resourceId: null })
  })

  it('skips a matching relation without a URL and uses the next one', () => {
    const links = findVersionLinks([
      { name: 'This resource has been replaced by a newer version', url: null },
      { name: 'This resource has been replaced by a newer version', url: '  ' },
      {
        name: 'This resource has been replaced by a newer version',
        url: `https://www.hydroshare.org/resource/${NEWER}`,
      },
    ])
    expect(links.replacedBy?.resourceId).toBe(NEWER)
  })

  it.each([[undefined], [null], [[]]])('finds nothing in %s', (relations) => {
    expect(findVersionLinks(relations)).toEqual({ replacedBy: null, versionOf: null })
  })

  it('does not treat other relation labels as versions', () => {
    const links = findVersionLinks([
      {
        name: 'This resource is referenced by',
        url: `http://www.hydroshare.org/resource/${NEWER}`,
      },
    ])
    expect(links).toEqual({ replacedBy: null, versionOf: null })
  })
})
