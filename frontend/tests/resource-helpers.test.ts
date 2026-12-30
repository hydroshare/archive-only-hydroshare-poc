import { describe, expect, it } from 'vitest'
import { safeUrl } from '../src/resource/format'
import { identifierAttributes, listIdentifiers } from '../src/resource/identifiers'
import { getLicenseBadge } from '../src/resource/license'

describe('safeUrl', () => {
  it.each(['http://example.org', 'https://example.org/a?b=c#d', '  https://example.org  '])(
    'allows %s',
    (url) => {
      expect(safeUrl(url)).toBe(url.trim())
    },
  )

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    ' javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'mailto:someone@example.org',
    '//example.org',
    '/resource/abc',
    'example.org',
    '',
    '   ',
    null,
    undefined,
  ])('does not allow %j', (url) => {
    expect(safeUrl(url)).toBeNull()
  })
})

describe('listIdentifiers', () => {
  it('lists the profiles with their icons, in the order given', () => {
    const items = listIdentifiers([
      { propertyID: 'ORCID', value: 'https://orcid.org/0000-0001-2345-6789' },
      { propertyID: 'GoogleScholarID', value: 'https://scholar.google.com/citations?user=x' },
    ])
    expect(items).toEqual([
      {
        key: 'ORCID',
        url: 'https://orcid.org/0000-0001-2345-6789',
        attrs: identifierAttributes.ORCID,
      },
      {
        key: 'GoogleScholarID',
        url: 'https://scholar.google.com/citations?user=x',
        attrs: identifierAttributes.GoogleScholarID,
      },
    ])
  })

  it('keeps a profile with no icon, without attributes', () => {
    expect(
      listIdentifiers([{ propertyID: 'Mastodon', value: 'https://example.social/@a' }]),
    ).toEqual([{ key: 'Mastodon', url: 'https://example.social/@a', attrs: undefined }])
  })

  it('leaves out the HydroShare user id, entries without an address, and addresses that are not http or https', () => {
    expect(
      listIdentifiers([
        { propertyID: 'HydroShareID', value: 'https://www.hydroshare.org/user/12/' },
        { propertyID: 'ORCID', value: '' },
        { propertyID: 'ORCID', value: 'javascript:alert(1)' },
        { propertyID: 'ORCID' },
        { value: 'https://example.org' },
      ]),
    ).toEqual([])
  })

  it.each([[undefined], [null], [[]]])('is empty for %j', (identifiers) => {
    expect(listIdentifiers(identifiers)).toEqual([])
  })

  it('has an icon file for each known profile', () => {
    const files = Object.keys(import.meta.glob('../public/img/identifiers/*')).map((path) =>
      path.replace('../public', ''),
    )
    for (const attrs of Object.values(identifierAttributes)) {
      expect(files).toContain(attrs.src)
    }
  })
})

describe('getLicenseBadge', () => {
  const badges = Object.keys(import.meta.glob('../public/img/cc-badges/*.png')).map((path) =>
    path.replace('../public', ''),
  )

  it.each([
    ['This resource is shared under the Creative Commons Attribution CC BY.', 'CC-BY'],
    [
      'This resource is shared under the Creative Commons Attribution-ShareAlike CC BY-SA.',
      'CC-BY-SA',
    ],
    [
      'This resource is shared under the Creative Commons Attribution-NoDerivs CC BY-ND.',
      'CC-BY-ND',
    ],
    [
      'This resource is shared under the Creative Commons Attribution-NoCommercial-ShareAlike CC BY-NC-SA.',
      'CC-BY-NC-SA',
    ],
    [
      'This resource is shared under the Creative Commons Attribution-NoCommercial CC BY-NC.',
      'CC-BY-NC',
    ],
    [
      'This resource is shared under the Creative Commons Attribution-NoCommercial-NoDerivs CC BY-NC-ND.',
      'CC-BY-NC-ND',
    ],
  ])('finds the badge for %s', (statement, name) => {
    const badge = getLicenseBadge(statement)
    expect(badge).toBe(`/img/cc-badges/${name}.png`)
    expect(badges).toContain(badge)
  })

  it.each([[undefined], [null], [''], ['All rights reserved'], ['Other license']])(
    'has no badge for %j',
    (statement) => {
      expect(getLicenseBadge(statement)).toBeUndefined()
    },
  )
})
