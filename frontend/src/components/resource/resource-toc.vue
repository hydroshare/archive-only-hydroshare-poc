<script setup lang="ts">
// Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
// discovery-atlas/frontend/src/components/base/toc.vue, 6016-dedicated-landing-page 670ce676d.
// The page is no longer in an iframe, so the sidebar is plain sticky and follows the window scroll.
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useToc } from '../../composables/useToc'
import { pickActiveSection, type TocOffset } from '../../resource/toc-active'

const { items } = useToc()
const activeItem = ref('')

/** A section counts as current slightly before its heading reaches the top. */
const ACTIVE_BAND_OFFSET = 80
/** Space left above a section when scrolling to it. */
const SCROLL_MARGIN = 16

function top(element: Element): number {
  return element.getBoundingClientRect().top + window.scrollY
}

function updateActive() {
  const offsets: TocOffset[] = []
  for (const item of items.value) {
    const element = document.querySelector(item.to)
    if (element) {
      offsets.push({ to: item.to, offsetTop: top(element) })
    }
  }
  const current = pickActiveSection(offsets, window.scrollY + ACTIVE_BAND_OFFSET)
  if (current) {
    activeItem.value = current
  }
}

function onClick(selector: string) {
  const element = document.querySelector(selector)
  if (!element) {
    return
  }
  activeItem.value = selector
  window.scrollTo({ top: top(element) - SCROLL_MARGIN, behavior: 'smooth' })
}

onMounted(() => {
  window.addEventListener('scroll', updateActive, { passive: true })
  window.addEventListener('resize', updateActive, { passive: true })
  nextTick(updateActive)
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', updateActive)
  window.removeEventListener('resize', updateActive)
})

watch(items, () => nextTick(updateActive))
</script>

<template>
  <aside v-if="items.length" id="app-toc" aria-label="On this page">
    <div class="toc-inner">
      <div class="toc-title">On this page</div>

      <ul>
        <li
          v-for="item of items"
          :key="item.to"
          :class="[
            'toc-item',
            { active: activeItem === item.to, 'toc-nested': item.level && item.level >= 4 },
          ]"
        >
          <a :href="item.to" class="toc-link" @click.prevent="onClick(item.to)">{{ item.text }}</a>
        </li>
      </ul>
    </div>
  </aside>
</template>

<style lang="scss" scoped>
#app-toc {
  // Stays in flow to reserve the column. The inner block sticks.
  align-self: stretch;
  width: 220px;
  flex-shrink: 0;
  padding: 0.25rem 0 0.5rem;
}

.toc-inner {
  position: sticky;
  top: 1rem;
}

.toc-title {
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgba(0, 0, 0, 0.45);
  padding: 0 0 0.5rem 0.875rem;
}

// Below 1440px the sidebar and the gap are too wide for a laptop screen.
@media (max-width: 1439px) {
  #app-toc {
    width: 170px;
    font-size: 0.875rem;
  }
}

// Below 1100px the content is too narrow for a sidebar. The page has a "Jump to section" menu there.
@media (max-width: 1099px) {
  #app-toc {
    display: none;
  }
}

#app-toc ul {
  list-style-type: none;
  padding-left: 0;
  margin: 0;
  // A continuous rail behind the items, so the active marker reads as a position along the page.
  border-left: 1px solid rgba(0, 0, 0, 0.09);
}

.toc-item {
  position: relative;
  font-size: 0.8125rem;
  line-height: 1.25rem;
  color: rgba(0, 0, 0, 0.6);
  transition:
    color 0.15s ease,
    background-color 0.15s ease;
  border-radius: 0 4px 4px 0;

  // The active segment of the rail sits on top of the shared 1px track.
  &::before {
    content: '';
    position: absolute;
    left: -1px;
    top: 0;
    bottom: 0;
    width: 2px;
    background-color: transparent;
    transition: background-color 0.15s ease;
  }

  &:hover {
    color: rgba(0, 0, 0, 0.87);
    background-color: rgba(0, 0, 0, 0.035);
  }

  &.active {
    color: #4bb5c1;
    font-weight: 600;

    &::before {
      background-color: #4bb5c1;
    }
  }

  &.toc-nested {
    font-size: 0.75rem;

    .toc-link {
      padding-left: 1.75rem;
    }
  }
}

.toc-link {
  display: block;
  color: inherit;
  text-decoration: none;
  padding: 0.3125rem 0.5rem 0.3125rem 0.875rem;

  &:focus-visible {
    outline: 2px solid #4bb5c1;
    outline-offset: -2px;
    border-radius: 4px;
  }
}
</style>
