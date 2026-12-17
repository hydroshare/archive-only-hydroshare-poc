import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SearchBox from '../src/components/search/search-box.vue'
import { useSearchHistory } from '../src/composables/useSearchHistory'
import { createAppVuetify } from '../src/plugins/vuetify'
import { EnumHistoryTypes } from '../src/types'

const fetchMock = vi.fn()
const logged: [string, EnumHistoryTypes][] = []
let wrapper: VueWrapper | undefined

function typeaheadResponse(texts: string[]) {
  const items = [
    {
      highlights: [
        { path: 'name', score: 1, texts: texts.map((value) => ({ type: 'hit', value })) },
      ],
    },
  ]
  return { ok: true, json: async () => items } as Response
}

/** Mounts the box and waits for it to finish setting up its typeahead. */
async function mountBox(props: Record<string, unknown> = {}) {
  wrapper = mount(SearchBox, {
    props: { modelValue: '', ...props },
    attachTo: document.body,
    global: { plugins: [createAppVuetify()] },
  })
  await flushPromises()
  return wrapper
}

/** Adds a history entry that is removed after the test. */
function logHistory(key: string, type: EnumHistoryTypes) {
  useSearchHistory().log(key, type)
  logged.push([key, type])
}

/** The hint items of the open menu, which Vuetify renders outside the component. */
function menuItems() {
  return [...document.body.querySelectorAll('.v-list-item')]
}

beforeEach(() => {
  localStorage.clear()
  fetchMock.mockResolvedValue(typeaheadResponse([]))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  logged.splice(0).forEach(([key, type]) => useSearchHistory().deleteHint(key, type))
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

describe('SearchBox', () => {
  it('shows the model value', async () => {
    const input = (await mountBox({ modelValue: 'snow' })).find('input')
    expect((input.element as HTMLInputElement).value).toBe('snow')
  })

  it('emits the typed value on enter', async () => {
    const box = await mountBox()
    const input = box.find('input')
    await input.setValue('streamflow')
    await input.trigger('keydown.enter')

    expect(box.emitted('update:modelValue')).toEqual([['streamflow']])
  })

  it('emits on every keystroke when eager', async () => {
    const box = await mountBox({ isEager: true })
    await box.find('input').setValue('sn')

    expect(box.emitted('update:modelValue')).toEqual([['sn']])
  })

  it('emits clear when the field is cleared', async () => {
    const box = await mountBox({ modelValue: 'snow' })
    await box.find('.v-field__clearable .v-icon').trigger('click')

    expect(box.emitted('clear')).toHaveLength(1)
  })

  it('asks the typeahead endpoint for the typed term and field after a pause', async () => {
    const box = await mountBox({ targetField: EnumHistoryTypes.CREATOR })
    await box.find('input').setValue('smith')
    expect(fetchMock).not.toHaveBeenCalled()

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1), { timeout: 2000 })
    const url = new URL(fetchMock.mock.calls[0][0], 'http://localhost')
    expect(url.pathname).toBe('/api/typeahead')
    expect(url.searchParams.get('term')).toBe('smith')
    expect(url.searchParams.get('field')).toBe('creator')
  })

  it('offers matching history for its own field', async () => {
    logHistory('streamflow data', EnumHistoryTypes.TERM)
    logHistory('streamflow author', EnumHistoryTypes.CREATOR)

    const box = await mountBox()
    await box.find('input').setValue('stream')
    await flushPromises()

    const text = menuItems().map((item) => item.textContent)
    expect(text).toHaveLength(1)
    expect(text[0]).toContain('streamflow data')
  })

  it('offers database hints after the history, and shows their text as text', async () => {
    logHistory('flow history', EnumHistoryTypes.TERM)
    fetchMock.mockResolvedValue(typeaheadResponse(['<img src=x onerror=alert(1)> flow']))

    const box = await mountBox()
    await box.find('input').setValue('flow')
    await vi.waitFor(() => expect(menuItems()).toHaveLength(2), { timeout: 2000 })

    expect(menuItems()[0].textContent).toContain('flow history')
    expect(menuItems()[1].textContent).toContain('<img src=x onerror=alert(1)> flow')
    expect(document.body.querySelector('.v-list-item img')).toBeNull()
  })

  it('bolds the typed text inside a hint', async () => {
    logHistory('snow water', EnumHistoryTypes.TERM)

    const box = await mountBox()
    await box.find('input').setValue('water')
    await box.find('input').setValue('snow')
    await flushPromises()

    const bold = document.body.querySelector('.v-list-item .font-weight-bold')
    expect(bold?.textContent).toBe('snow')
  })

  it('searches for a hint when it is chosen', async () => {
    logHistory('streamflow data', EnumHistoryTypes.TERM)

    const box = await mountBox()
    await box.find('input').setValue('stream')
    await flushPromises()
    menuItems()[0].dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await flushPromises()

    expect(box.emitted('update:modelValue')?.at(-1)).toEqual(['streamflow data'])
    expect(box.emitted('hint-selected')).toEqual([['streamflow data']])
  })

  it('deletes a history hint without searching for it', async () => {
    logHistory('streamflow data', EnumHistoryTypes.TERM)

    const box = await mountBox()
    await box.find('input').setValue('stream')
    await flushPromises()
    const button = document.body.querySelector('.v-list-item .v-btn') as HTMLElement
    button.click()
    await flushPromises()

    expect(useSearchHistory().searchHints('', EnumHistoryTypes.TERM)).toEqual([])
    expect(box.emitted('hint-selected')).toBeUndefined()
  })

  it('does not update after it is unmounted', async () => {
    const box = await mountBox()
    await box.find('input').setValue('snow')
    box.unmount()
    wrapper = undefined

    await new Promise((resolve) => setTimeout(resolve, 700))
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
