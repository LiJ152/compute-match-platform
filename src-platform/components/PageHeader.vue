<template>
  <header :class="['page-hero-head', { 'has-tabs': hasTabs }]">
    <div class="ph-main">
      <div class="ph-left">
        <div class="ph-title-row">
          <h1 class="ph-title">{{ title }}</h1>
          <slot name="badge" />
        </div>
        <p v-if="subtitle || $slots.subtitle" class="ph-sub">
          <slot name="subtitle">{{ subtitle }}</slot>
        </p>
      </div>
      <div v-if="$slots.actions" class="ph-actions">
        <slot name="actions" />
      </div>
    </div>

    <div v-if="hasTabs" class="ph-tabs-bar">
      <div class="ph-tabs" role="tablist" :aria-label="tabsLabel || title">
        <slot name="tabs" />
      </div>
      <div v-if="$slots.tabsRight" class="ph-tabs-right">
        <slot name="tabsRight" />
      </div>
    </div>
  </header>
</template>

<script setup>
import { computed, useSlots } from 'vue'

defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  tabsLabel: { type: String, default: '' }
})

const slots = useSlots()
const hasTabs = computed(() => Boolean(slots.tabs))
</script>
