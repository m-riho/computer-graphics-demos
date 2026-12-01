<script setup lang="ts">
defineProps<{ label: string; min: number; max: number; step?: number; unit?: string }>()
const value = defineModel<number>({ required:true })
</script>
<template>
  <label class="lab-range">
    <span>{{ label }} <span class="lab-value" aria-hidden="true">{{ value }}{{ unit }}</span></span>
    <input v-model.number="value" type="range" :min="min" :max="max" :step="step ?? 1" />
  </label>
</template>
