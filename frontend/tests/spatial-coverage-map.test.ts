import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import SpatialCoverageMap from '../src/components/search-results/spatial-coverage-map.vue'
import { createAppVuetify } from '../src/plugins/vuetify'

afterEach(() => {
  document.body.innerHTML = ''
})

function mountMap(feature: Record<string, unknown>) {
  return mount(SpatialCoverageMap, {
    props: { feature },
    attachTo: document.body,
    global: { plugins: [createAppVuetify()] },
  })
}

describe('SpatialCoverageMap', () => {
  it('creates a map with its controls for a box', () => {
    const wrapper = mountMap({ '@type': 'GeoShape', box: '35 -114.5 43 -105.5' })

    expect(wrapper.find('.leaflet-container').exists()).toBe(true)
    expect(wrapper.find('.leaflet-control-layers').exists()).toBe(true)
    expect(wrapper.find('.leaflet-control-zoom').exists()).toBe(true)
    expect(wrapper.find('[title="Recenter"]').exists()).toBe(true)
    expect(wrapper.find('.leaflet-control-zoom-fullscreen').exists()).toBe(true)
  })

  it('creates a map for a point', () => {
    const wrapper = mountMap({ '@type': 'GeoCoordinates', latitude: 46.85, longitude: -121.76 })
    expect(wrapper.find('.leaflet-container').exists()).toBe(true)
  })

  it('still shows a map when the coverage cannot be drawn', () => {
    const wrapper = mountMap({ '@type': 'GeoShape', box: 'nonsense' })
    expect(wrapper.find('.leaflet-container').exists()).toBe(true)
  })

  it('removes the map when it is unmounted', () => {
    const wrapper = mountMap({ '@type': 'GeoShape', box: '35 -114.5 43 -105.5' })
    const container = wrapper.find('.leaflet-container').element
    expect(container.querySelector('.leaflet-map-pane')).not.toBeNull()

    wrapper.unmount()
    expect(container.querySelector('.leaflet-map-pane')).toBeNull()
  })
})
