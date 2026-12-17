import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import type { ISearchFilters } from '../src/components/search-results/filter'
import { createSearchFilters } from '../src/components/search-results/search-filters'
import SearchSidebar from '../src/components/search-results/search-sidebar.vue'
import { createAppVuetify } from '../src/plugins/vuetify'

let filters: ISearchFilters

async function mountSidebar() {
  filters = reactive(createSearchFilters()) as ISearchFilters
  const wrapper = mount(SearchSidebar, {
    props: { filters },
    attachTo: document.body,
    global: { plugins: [createAppVuetify()] },
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [] } as Response))
})

afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('SearchSidebar', () => {
  it('has a text field for each text filter and a panel for each other filter', async () => {
    const wrapper = await mountSidebar()
    expect(wrapper.findAll('input[type="text"]')).toHaveLength(3)
    expect(wrapper.findAll('.v-expansion-panel')).toHaveLength(5)
    const titles = wrapper.findAll('.v-expansion-panel-title').map((title) => title.text())
    expect(titles).toEqual([
      'Temporal coverage',
      'Content type',
      'Availability',
      'Date created',
      'Publication year',
    ])
  })

  it('turns a filter on and tells the page when its switch is used', async () => {
    const wrapper = await mountSidebar()
    await wrapper.findAll('.v-expansion-panel-title input[type="checkbox"]')[4].setValue(true)

    expect(filters.publicationYear.isEnabled).toBe(true)
    expect(wrapper.emitted('change')).toHaveLength(1)
  })

  it('enables a select filter and tells the page when an option is chosen', async () => {
    const wrapper = await mountSidebar()
    await wrapper.findAll('.v-expansion-panel')[2].find('.v-expansion-panel-title').trigger('click')
    await flushPromises()
    const published = wrapper.find('input[type="checkbox"][value="Published"]')
    await published.setValue(true)

    // A checkbox group that starts empty holds the chosen value until the page is created again
    // from the new URL, which turns it into a list.
    expect([filters.availability.value].flat()).toEqual(['Published'])
    expect(filters.availability.isEnabled).toBe(true)
    expect(wrapper.emitted('change')).toHaveLength(1)
  })

  it('edits a text filter as it is typed, and tells the page on enter', async () => {
    const wrapper = await mountSidebar()
    const subject = wrapper.findAll('input[type="text"]')[0]
    await subject.setValue('snow')
    expect(filters.subject.value).toBe('snow')
    expect(wrapper.emitted('change')).toBeUndefined()

    await subject.trigger('keyup.enter')
    expect(wrapper.emitted('change')).toHaveLength(1)
  })

  it('clears a text filter and tells the page when its field is cleared', async () => {
    const wrapper = await mountSidebar()
    filters.subject.value = 'snow'
    await flushPromises()
    await wrapper.find('.v-field__clearable .v-icon').trigger('click')

    expect(filters.subject.value).toBe('')
    expect(wrapper.emitted('change')).toHaveLength(1)
  })

  it('enables a range filter and tells the page when its range is committed', async () => {
    const wrapper = await mountSidebar()
    await wrapper.findAll('.v-expansion-panel')[4].find('.v-expansion-panel-title').trigger('click')
    await flushPromises()
    const [start] = wrapper.findAll('.v-expansion-panel')[4].findAll('input[type="number"]')
    await start.setValue('2015')
    expect(filters.publicationYear.value).toEqual([2015, new Date().getFullYear()])

    await start.trigger('blur')
    expect(filters.publicationYear.isEnabled).toBe(true)
    expect(wrapper.emitted('change')).toHaveLength(1)
  })

  it('disables the clear button until a filter is active, then clears every filter once', async () => {
    const wrapper = await mountSidebar()
    const button = wrapper.find('button.v-btn--block')
    expect(button.attributes('disabled')).toBeDefined()

    filters.subject.value = 'snow'
    filters.publicationYear.enable()
    await flushPromises()
    expect(button.attributes('disabled')).toBeUndefined()

    await button.trigger('click')
    expect(filters.subject.value).toBeNull()
    expect(filters.publicationYear.isEnabled).toBe(false)
    expect(wrapper.emitted('change')).toHaveLength(1)
  })
})
