<template>
  <Teleport v-if="leftReady && $slots.left" to="#topbar-slot-left">
    <slot name="left" />
  </Teleport>
  <Teleport v-if="actionsReady && $slots.actions" to="#topbar-slot-actions">
    <slot name="actions" />
  </Teleport>
</template>

<script setup>
import { onMounted, ref } from 'vue'

const leftReady = ref(false)
const actionsReady = ref(false)

onMounted(() => {
  leftReady.value = Boolean(document.getElementById('topbar-slot-left'))
  actionsReady.value = Boolean(document.getElementById('topbar-slot-actions'))
})
</script>
