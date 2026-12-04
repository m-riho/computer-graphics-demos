<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import LightLab from './LightLab.vue'
import IntersectionLab from './IntersectionLab.vue'
import OpticsLab from './OpticsLab.vue'
import ReflectionLab from './ReflectionLab.vue'
import RecursiveLab from './RecursiveLab.vue'
import ProcessLab from './ProcessLab.vue'
import GILab from './GILab.vue'
import BvhConstructionLab from './BvhConstructionLab.vue'
import TriangleMethodsLab from './TriangleMethodsLab.vue'
import SlabLab from './SlabLab.vue'
import './lab.css'

const props = defineProps<{ topic:string }>()
const revision = ref(0)
const markerId = useId()
const active = computed(()=>{
  if (['point-area-light','umbra-penumbra','shadow-ray','shadow-mapping'].includes(props.topic)) return LightLab
  if (props.topic==='reflection') return ReflectionLab
  if (props.topic==='reflection-refraction') return OpticsLab
  if (props.topic==='recursive-tracing') return RecursiveLab
  if (props.topic==='process-visualizer') return ProcessLab
  if (props.topic==='global-illumination') return GILab
  if (['triangle-cross-product','moller-trumbore'].includes(props.topic)) return TriangleMethodsLab
  if (props.topic==='slab') return SlabLab
  if (props.topic==='bvh-construction') return BvhConstructionLab
  return IntersectionLab
})
</script>
<template>
  <section class="raytracing-demo" aria-label="操作と計算結果">
    <component :is="active" :key="topic+revision" :topic="topic" v-bind="active === OpticsLab ? { markerId } : {}"/>
    <button class="lab-reset" type="button" @click="revision++">初期値に戻す</button>
  </section>
</template>
