import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import AuthorProfile from '../src/components/resource/author-profile.vue'
import { createAppVuetify } from '../src/plugins/vuetify'
import type { ICreator } from '../src/resource/types'

async function openProfile(creator: ICreator) {
  const wrapper = mount(AuthorProfile, {
    props: { creator },
    attachTo: document.body,
    global: { plugins: [createAppVuetify()] },
  })
  await wrapper.find('span.cursor-pointer').trigger('click')
  await flushPromises()
  // The menu is rendered outside the component, at the end of the page.
  return { wrapper, card: document.body.querySelector('.profile-card') }
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('AuthorProfile', () => {
  it('shows the name and opens a card with the details in the file', async () => {
    const { wrapper, card } = await openProfile({
      '@type': 'Person',
      name: 'David Tarboton',
      email: 'dtarb@usu.edu',
      address: 'Logan, UT',
      affiliation: { name: 'Utah State University', url: 'https://www.usu.edu/' },
      identifier: [{ propertyID: 'ORCID', value: 'https://orcid.org/0000-0001-2345-6789' }],
    })

    expect(wrapper.text()).toContain('David Tarboton')
    expect(card?.textContent).toContain('Author')
    expect(card?.textContent).toContain('Logan, UT')
    expect(card?.querySelector('a[href="https://www.usu.edu/"]')?.textContent).toContain(
      'Utah State University',
    )
    expect(
      card
        ?.querySelector('a[href="https://orcid.org/0000-0001-2345-6789"] img')
        ?.getAttribute('src'),
    ).toBe('/img/identifiers/orcid.logo.icon.svg')
    expect(card?.querySelector('a[href="mailto:dtarb@usu.edu"]')).not.toBeNull()
    wrapper.unmount()
  })

  it('calls an organization an organization', async () => {
    const { card, wrapper } = await openProfile({ '@type': 'Organization', name: 'CUAHSI' })
    expect(card?.textContent).toContain('Organization')
    expect(card?.textContent).not.toContain('Author')
    wrapper.unmount()
  })

  it('has no link to a HydroShare profile', async () => {
    const { card, wrapper } = await openProfile({
      name: 'Someone',
      identifier: [{ propertyID: 'HydroShareID', value: 'https://www.hydroshare.org/user/12/' }],
    })
    expect(card?.querySelector('a[href*="hydroshare.org"]')).toBeNull()
    expect(card?.textContent).not.toContain('Profile')
    wrapper.unmount()
  })

  it('does not link addresses that are not http or https', async () => {
    const { card, wrapper } = await openProfile({
      name: 'Someone',
      url: 'javascript:alert(1)',
      affiliation: { name: 'Somewhere', url: 'javascript:alert(2)' },
      identifier: [{ propertyID: 'ORCID', value: 'javascript:alert(3)' }],
    })
    expect(card?.querySelector('a[href^="javascript:"]')).toBeNull()
    expect(card?.textContent).toContain('Somewhere')
    expect(card?.textContent).not.toContain('Website')
    wrapper.unmount()
  })
})
