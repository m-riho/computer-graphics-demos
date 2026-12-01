<script setup lang="ts">
import {computed,ref,watchPostEffect} from 'vue'
import LabRange from './LabRange.vue'
import {createProcessScene,renderProcessImage,tracePixel} from '../../packages/cg-algorithms/src/raytracing-process.ts'
const local=ref(true),reflection=ref(true),refraction=ref(true),mirror=ref(.85),limit=ref(4),px=ref(16),py=ref(12)
const frames=ref<HTMLCanvasElement[]>([]),times=ref<number[]>([])
const scene=computed(()=>{const s=createProcessScene();s.objects.find(o=>o.id==='mirror')!.material.reflectivity=mirror.value;return s})
const options=computed(()=>({localLighting:local.value,reflection:reflection.value,refraction:refraction.value}))
const depths=[0,1,2,4]
const colors=computed(()=>depths.map(d=>tracePixel(scene.value,px.value,py.value,32,24,{...options.value,maxDepth:Math.min(d,limit.value),recordEvents:false}).color))
watchPostEffect(()=>{const ms:number[]=[];for(let i=0;i<depths.length;i++){const c=frames.value[i]?.getContext('2d');if(!c)continue;const start=performance.now();const img=renderProcessImage(scene.value,32,24,{...options.value,maxDepth:Math.min(depths[i],limit.value)});const data=c.createImageData(32,24);data.data.set(img.pixels);c.putImageData(data,0,0);ms.push(performance.now()-start)}times.value=ms})
</script>
<template>
 <div class="lab-controls"><LabRange v-model="mirror" label="鏡の反射率" :min="0" :max="1" :step=".05"/><LabRange v-model="limit" label="終了条件：深さ上限" :min="0" :max="4"/><label class="lab-check"><input type="checkbox" v-model="local"/>局所照明</label><label class="lab-check"><input type="checkbox" v-model="reflection"/>鏡面反射</label><label class="lab-check"><input type="checkbox" v-model="refraction"/>屈折</label></div>
 <div class="recursion-grid"><figure v-for="(d,i) in depths" :key="d"><figcaption>深さ {{Math.min(d,limit)}}（比較設定 {{d}}）</figcaption><canvas :ref="el=>{if(el)frames[i]=el as HTMLCanvasElement}" width="32" height="24" class="lab-render" :aria-label="'再帰深さ'+Math.min(d,limit)+'のCPU計算画像'" role="img"/><p>{{times[i]?.toFixed(1)}} ms</p></figure></div>
 <div class="lab-controls"><LabRange v-model="px" label="比較画素 x" :min="0" :max="31"/><LabRange v-model="py" label="比較画素 y" :min="0" :max="23"/></div>
 <div class="lab-facts" data-raytracing-result><span v-for="(c,i) in colors" :key="i">深さ{{Math.min(depths[i],limit)}}：線形RGB ({{c.map(n=>n.toFixed(3)).join(', ')}})</span></div>
 <p class="lab-note">同じシーン・カメラ・露出を固定。D12と同じtracePixelで計算しています。0：追加レイを打たない終端の環境項、1：直接光・鏡の1反射とガラスへの入射、2：ガラスからの出射や2回目の反射、4：さらに先の経路。上限に達した子も環境項を返します。</p>
 <p class="lab-note">局所・反射・透過を重み付きで合成し、重みの総和は1以下です。項をOFFにしても他の項を増幅しません。非吸収ガラス・理想鏡面の簡略モデルで、拡散間接光を含む厳密な光輸送ではありません。</p>
</template>
<style scoped>.recursion-grid{display:grid;grid-template-columns:1fr 1fr;gap:.6rem}.recursion-grid figure{margin:0}.recursion-grid canvas{image-rendering:pixelated}.recursion-grid p{font-size:.8rem;margin:.2rem 0}@media(max-width:480px){.recursion-grid{grid-template-columns:1fr}}</style>
