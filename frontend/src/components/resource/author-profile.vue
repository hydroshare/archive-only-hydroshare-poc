<!--
  Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
  discovery-atlas/frontend/src/components/landing-page/cd.author-profile.vue,
  6016-dedicated-landing-page 670ce676d.
-->
<script setup lang="ts">
import { computed } from 'vue'
import { listIdentifiers } from '../../resource/identifiers'
import { safeUrl } from '../../resource/format'
import type { ICreator } from '../../resource/types'

const props = defineProps<{ creator: ICreator }>()

const isOrganization = computed(() => props.creator['@type'] === 'Organization')
const identifiers = computed(() => listIdentifiers(props.creator.identifier))
const affiliationUrl = computed(() => safeUrl(props.creator.affiliation?.url))
const website = computed(() => safeUrl(props.creator.url))
const hasActions = computed(() => Boolean(props.creator.email || website.value))
</script>

<template>
  <v-menu offset-y :close-on-content-click="false" class="d-inline">
    <template #activator="{ props: activatorProps }">
      <span class="mr-2 cursor-pointer" v-bind="activatorProps">
        <span class="d-inline-block">
          {{ creator.name }}
          <v-icon size="small">mdi-menu-down</v-icon>
        </span>
      </span>
    </template>

    <v-card class="profile-card" min-width="300" max-width="360">
      <div class="profile-banner" />
      <div class="profile-header">
        <v-avatar size="72" color="grey-lighten-3" class="profile-avatar">
          <v-icon size="48" color="grey-darken-1">
            {{ isOrganization ? 'mdi-domain' : 'mdi-account' }}
          </v-icon>
        </v-avatar>
        <div class="profile-identity">
          <div class="profile-name">{{ creator.name }}</div>
          <div class="profile-title text-medium-emphasis">
            {{ isOrganization ? 'Organization' : 'Author' }}
          </div>
        </div>
      </div>

      <v-card-text
        v-if="creator.affiliation?.name || creator.address"
        class="profile-meta pt-0 pb-3"
      >
        <div v-if="creator.affiliation?.name" class="profile-row">
          <v-icon size="16" class="profile-row-icon">mdi-domain</v-icon>
          <span v-if="affiliationUrl">
            <a :href="affiliationUrl" target="_blank" rel="noopener">
              {{ creator.affiliation.name }}
            </a>
          </span>
          <span v-else>{{ creator.affiliation.name }}</span>
        </div>
        <div v-if="creator.address" class="profile-row">
          <v-icon size="16" class="profile-row-icon">mdi-map-marker-outline</v-icon>
          {{ creator.address }}
        </div>
      </v-card-text>

      <v-divider v-if="identifiers.length" />

      <v-card-text v-if="identifiers.length" class="py-3">
        <div class="profile-section-label">External Profiles</div>
        <div class="d-flex flex-wrap align-center" style="gap: 0.5rem">
          <a
            v-for="identifier of identifiers"
            :key="identifier.key"
            :href="identifier.url"
            target="_blank"
            rel="noopener"
            class="identifier-link"
            :title="identifier.attrs ? identifier.attrs.title : identifier.key"
          >
            <img
              v-if="identifier.attrs"
              :src="identifier.attrs.src"
              :alt="identifier.attrs.title"
              class="identifier-icon"
            />
            <span v-else class="identifier-fallback">
              <v-icon size="18">mdi-link-variant</v-icon>
              {{ identifier.key }}
            </span>
          </a>
        </div>
      </v-card-text>

      <v-divider v-if="hasActions" />

      <v-card-actions v-if="hasActions" class="profile-actions px-4 py-3">
        <v-btn
          v-if="creator.email"
          :href="`mailto:${creator.email}`"
          variant="text"
          size="small"
          prepend-icon="mdi-email-outline"
        >
          Email
        </v-btn>
        <v-spacer />
        <v-btn
          v-if="website"
          :href="website"
          target="_blank"
          rel="noopener"
          size="small"
          variant="flat"
          color="primary"
        >
          Website
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-menu>
</template>

<style lang="scss" scoped>
@use './author-profile.scss';

.identifier-link {
  display: inline-flex;
  align-items: center;
  text-decoration: none;
  transition:
    transform 0.12s ease,
    filter 0.12s ease;
}

.identifier-link:hover {
  transform: translateY(-1px);
  filter: brightness(0.9);
}

.identifier-icon {
  width: 24px;
  height: 24px;
  object-fit: contain;
}

.identifier-fallback {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  color: rgba(0, 0, 0, 0.7);
}
</style>
