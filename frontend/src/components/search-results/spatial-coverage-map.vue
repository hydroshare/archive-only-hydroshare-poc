<!--
  Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
  discovery-atlas/frontend/src/components/search-results/cd.spatial-coverage-map.vue,
  develop 134c856b6 and 6016-dedicated-landing-page e8fd8d6db.
-->
<template>
  <v-card class="spatial-coverage-map">
    <div ref="mapElement" class="map-container" />
  </v-card>
</template>

<script setup lang="ts">
import L from 'leaflet'
import 'leaflet.fullscreen'
import 'leaflet.fullscreen/dist/Control.FullScreen.css'
import 'leaflet/dist/leaflet.css'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { parseSpatialCoverage } from '../../spatial-coverage'
import type { ISpatialGeo } from '../../types'

const props = defineProps<{ feature: ISpatialGeo }>()

// Leaflet builds the marker image paths from its own stylesheet location, which a bundler breaks.
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl
L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
})

const boxMaxZoom = 18
const pointMaxZoom = 7

/** A button that shows the whole shape again. */
class RecenterControl extends L.Control {
  private onRecenter: () => void

  constructor(onRecenter: () => void, options?: L.ControlOptions) {
    super(options)
    this.onRecenter = onRecenter
  }

  onAdd(): HTMLElement {
    const button = L.DomUtil.create('div', 'leaflet-bar leaflet-control')
    button.setAttribute('title', 'Recenter')
    button.innerHTML = '<a role="button"><i class="mdi mdi-target" aria-hidden="true"></i></a>'
    L.DomEvent.on(button, 'click', (event) => {
      L.DomEvent.stopPropagation(event)
      this.onRecenter()
    })
    return button
  }
}

const mapElement = useTemplateRef<HTMLElement>('mapElement')
let map: L.Map | undefined

onMounted(() => {
  const shape = L.featureGroup()
  map = createMap(mapElement.value!, shape)
  drawShape(map, shape)
})

onBeforeUnmount(() => {
  map?.remove()
  map = undefined
})

function createMap(element: HTMLElement, shape: L.FeatureGroup): L.Map {
  const result = L.map(element, {
    scrollWheelZoom: true,
    zoomControl: false,
    maxBounds: L.latLngBounds(L.latLng(-90, -180), L.latLng(90, 180)),
    maxBoundsViscosity: 1.0,
    fullscreenControl: true,
    fullscreenControlOptions: {
      position: 'bottomright',
      content: '<i class="mdi mdi-fullscreen" aria-hidden="true"></i>',
    },
  })

  const streets = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution:
      'Map data &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors',
    maxZoom: boxMaxZoom,
  })
  const satellite = L.tileLayer('https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
    maxZoom: boxMaxZoom,
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
  })

  result.attributionControl.setPrefix('<a href="https://leafletjs.com/" target="blank">Leaflet</a>')
  L.control
    .layers(
      { Streets: streets, Satelite: satellite },
      { 'Spatial Extent': shape },
      { position: 'topright' },
    )
    .addTo(result)
  L.control.zoom({ position: 'bottomright' }).addTo(result)
  new RecenterControl(() => recenter(result, shape), { position: 'bottomright' }).addTo(result)

  // Show the default layers at start.
  result.addLayer(streets)
  result.addLayer(shape)
  return result
}

function drawShape(target: L.Map, shape: L.FeatureGroup) {
  shape.clearLayers()
  const spatial = parseSpatialCoverage(props.feature)
  if (spatial?.kind === 'point') {
    shape.addLayer(L.marker(L.latLng(spatial.latitude, spatial.longitude)))
  } else if (spatial?.kind === 'box') {
    shape.addLayer(L.rectangle(spatial.corners))
  }
  recenter(target, shape)
}

function recenter(target: L.Map, shape: L.FeatureGroup) {
  const bounds = shape.getBounds()
  if (bounds.isValid()) {
    const isPoint = parseSpatialCoverage(props.feature)?.kind === 'point'
    target.fitBounds(bounds, { maxZoom: isPoint ? pointMaxZoom : boxMaxZoom })
  } else {
    target.setView([30, 0], 1)
  }
}
</script>

<style scoped>
.map-container {
  min-width: 25rem;
  min-height: 15rem;
}

.spatial-coverage-map {
  padding: 2px;
}
</style>
