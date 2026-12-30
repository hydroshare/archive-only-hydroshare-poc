import { Notifications } from '@cznethub/cznet-vue-core'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '../src/App.vue'
import { configKey } from '../src/config'
import { createAppVuetify } from '../src/plugins/vuetify'
import { createAppRouter } from '../src/router'

async function mountAt(path: string) {
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()
  const wrapper = mount(App, {
    attachTo: document.body,
    global: {
      plugins: [router, createAppVuetify()],
      provide: { [configKey as symbol]: { appName: 'Test App' } },
    },
  })
  return { router, wrapper }
}

describe('router', () => {
  it('resolves the three routes', () => {
    const router = createAppRouter(createMemoryHistory())
    expect(router.resolve('/').name).toBe('home')
    expect(router.resolve('/search/').name).toBe('search')
    const resource = router.resolve('/resource/abc123')
    expect(resource.name).toBe('resource')
    expect(resource.params.resourceId).toBe('abc123')
  })
})

describe('views', () => {
  it('shows the configured app name in the header and on the home page', async () => {
    const { wrapper } = await mountAt('/')
    expect(wrapper.find('header').text()).toContain('Test App')
    expect(wrapper.find('h1').text()).toBe('Welcome to Test App')
  })

  it('renders the search page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => [] } as Response),
    )
    const { wrapper } = await mountAt('/search/')
    await flushPromises()
    expect(wrapper.find('main').text()).toContain('Discover')
    expect(wrapper.find('header').text()).toContain('Test App')
    vi.unstubAllGlobals()
  })

  it('renders the resource page inside the app, with a message when storage is not configured', async () => {
    const { wrapper } = await mountAt('/resource/abc123')
    await flushPromises()
    expect(wrapper.find('header').text()).toContain('Test App')
    expect(wrapper.find('main').text()).toContain("We couldn't load this resource.")
    expect(wrapper.find('main').text()).toContain('Storage is not configured')
  })
})

describe('notifications', () => {
  it('shows a toast from cznet-vue-core through Vuetify', async () => {
    await mountAt('/')
    Notifications.toast({ message: 'Search failed', type: 'error' })
    await flushPromises()
    expect(document.body.textContent).toContain('Search failed')
  })
})
