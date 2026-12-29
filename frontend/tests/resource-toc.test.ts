import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import ResourceToc from '../src/components/resource/resource-toc.vue'
import { useToc } from '../src/composables/useToc'

const { setToc, clearToc } = useToc()

function section(id: string, top: number) {
  const element = document.createElement('div')
  element.id = id
  element.getBoundingClientRect = () => ({ top: top - window.scrollY }) as DOMRect
  document.body.appendChild(element)
  return element
}

beforeEach(() => {
  clearToc()
  vi.stubGlobal('scrollY', 0)
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
})

afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('ResourceToc', () => {
  it('renders nothing when there are no items', () => {
    const wrapper = mount(ResourceToc)
    expect(wrapper.find('aside').exists()).toBe(false)
  })

  it('lists the items, nested ones marked', async () => {
    setToc([
      { text: 'Overview', to: '#overview' },
      { text: 'Content', to: '#content' },
      { text: 'Files', to: '#fileExplorer', level: 4 },
    ])
    const wrapper = mount(ResourceToc)
    await nextTick()

    const items = wrapper.findAll('.toc-item')
    expect(items.map((item) => item.text())).toEqual(['Overview', 'Content', 'Files'])
    expect(items.map((item) => item.classes('toc-nested'))).toEqual([false, false, true])
    expect(wrapper.find('a').attributes('href')).toBe('#overview')
  })

  it('scrolls to the section and marks it active when an item is clicked', async () => {
    section('overview', 0)
    section('content', 900)
    setToc([
      { text: 'Overview', to: '#overview' },
      { text: 'Content', to: '#content' },
    ])
    const wrapper = mount(ResourceToc, { attachTo: document.body })
    await nextTick()

    await wrapper.findAll('a')[1].trigger('click')

    expect(window.scrollTo).toHaveBeenCalledWith({ top: 884, behavior: 'smooth' })
    expect(wrapper.findAll('.toc-item')[1].classes('active')).toBe(true)
    wrapper.unmount()
  })

  it('does not scroll when the section is not on the page', async () => {
    setToc([{ text: 'Missing', to: '#missing' }])
    const wrapper = mount(ResourceToc, { attachTo: document.body })
    await nextTick()

    await wrapper.find('a').trigger('click')

    expect(window.scrollTo).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('marks the section the page is scrolled to as active', async () => {
    section('overview', 0)
    section('content', 900)
    setToc([
      { text: 'Overview', to: '#overview' },
      { text: 'Content', to: '#content' },
    ])
    const wrapper = mount(ResourceToc, { attachTo: document.body })
    await flushPromises()
    expect(wrapper.findAll('.toc-item')[0].classes('active')).toBe(true)

    vi.stubGlobal('scrollY', 850)
    window.dispatchEvent(new Event('scroll'))
    await flushPromises()

    expect(wrapper.findAll('.toc-item')[1].classes('active')).toBe(true)
    expect(wrapper.findAll('.toc-item')[0].classes('active')).toBe(false)
    wrapper.unmount()
  })
})
