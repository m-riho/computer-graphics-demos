<script setup lang="ts">
import { computed, ref, useId, watchPostEffect } from 'vue'
import LabRange from './LabRange.vue'
import type { ProcessScene, TraceEvent } from '../../packages/cg-algorithms/src/raytracing-process.ts'
import type { Vec3 } from '../../packages/cg-algorithms/src/matrix4.ts'
import { difference, dot, unit, pointOnRay } from '../../packages/cg-algorithms/src/visibility-rays.ts'
const props=defineProps<{scene:ProcessScene;events:TraceEvent[];kinds:string[];width:number;height:number;pixelX:number;pixelY:number;paused?:boolean;eventSeconds?:number;rayEndpoints?:{rayId:number;point:Vec3}[]}>()
const world=ref<SVGSVGElement>()
// SVGの開始時刻ではなく、各レイ要素が追加された時刻から再生する。
const startedAnimations=new WeakSet<SVGAnimationElement>()
watchPostEffect(()=>{
 void props.events
 if(!world.value)return
 if(props.paused)world.value.pauseAnimations();else world.value.unpauseAnimations()
 for(const animation of Array.from(world.value.querySelectorAll<SVGAnimationElement>('animate'))){
  if(startedAnimations.has(animation))continue
  animation.beginElement()
  startedAnimations.add(animation)
 }
})
const forwardDuration=computed(()=>`${props.eventSeconds??.25}s`)
const returnDuration=computed(()=>`${props.eventSeconds??.4}s`)
const yaw=ref(25),pitch=ref(22),zoom=ref(1)
const arrowId=useId()
const dragging=ref<{x:number;y:number}|null>(null)
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const basis=computed(()=>{const a=yaw.value*Math.PI/180,b=pitch.value*Math.PI/180;const forward:Vec3=[Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)];return {forward,right:unit(cross([0,1,0],forward)),up:unit(cross(forward,unit(cross([0,1,0],forward))))}})
function project(p:Vec3){const q=difference(p,[0,1,0]),b=basis.value;const scale=55*zoom.value*12/(12-dot(q,b.forward));return {x:320+dot(q,b.right)*scale,y:205-dot(q,b.up)*scale,scale}}
function polygon(o:ProcessScene['objects'][number]){if(o.kind!=='rectangle')return '';const v=cross(o.normal,o.uAxis);return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>project(o.center.map((n,i)=>n+a*o.halfWidth*o.uAxis[i]+b*o.halfHeight*v[i]) as Vec3)).map(p=>`${p.x},${p.y}`).join(' ')}
const color=(v:Vec3)=>`rgb(${v.map(n=>Math.round(Math.max(0,Math.min(1,n))*255)).join(',')})`
const ordered=computed(()=>[...props.scene.objects].sort((a,b)=>dot(a.center,basis.value.forward)-dot(b.center,basis.value.forward)))
const rayColors:Record<string,string>={primary:'#174ea6',shadow:'#926000',reflection:'#b33a28',refraction:'#00796b'}
const rayNames:Record<string,string>={primary:'一次レイ',shadow:'影レイ',reflection:'反射レイ',refraction:'屈折レイ'}
const activeEvent=computed(()=>props.events.at(-1))
const activeLabel=computed(()=>{const e=activeEvent.value;if(!e)return '';return `${rayNames[e.kind]} #${e.rayId}：${e.type==='return'?'色を返す':e.type==='spawn'?'発射':e.type==='hit'?'交点に到達':e.type==='miss'?'背景に到達':e.type==='shadow'?'光源への遮蔽を確認':e.type==='pixel'?'画素色が確定':'次のレイを確認'}`})
const dashes:Record<string,string>={primary:'',shadow:'4 4',reflection:'10 4',refraction:'2 3'}
const currentHit=computed(()=>[...props.events].reverse().find(e=>e.type==='hit')?.hit)
const normalEnd=computed(()=>currentHit.value?project(currentHit.value.point.map((n,i)=>n+.65*currentHit.value!.normal[i]) as Vec3):null)
const lines=computed(()=>props.events.filter(e=>e.type==='spawn'&&props.kinds.includes(e.kind)).map(e=>{
 const hit=props.events.find(h=>(h.type==='hit'||h.type==='shadow')&&h.rayId===e.rayId)
 const endpoint=props.rayEndpoints?.find(p=>p.rayId===e.rayId)?.point ?? hit?.hit?.point ?? (e.kind==='shadow'?props.scene.light.position:pointOnRay(e.ray,4))
 return {event:e,active:activeEvent.value?.rayId===e.rayId,start:project(e.ray.origin),end:project(endpoint),returnEvent:props.events.at(-1)?.type==='return'&&props.events.at(-1)?.rayId===e.rayId?props.events.at(-1):undefined,returned:props.events.some(r=>r.type==='return'&&r.rayId===e.rayId)}
}))
function move(e:PointerEvent){if(!dragging.value)return;yaw.value+=(e.clientX-dragging.value.x)*.4;pitch.value=Math.max(-10,Math.min(75,pitch.value+(e.clientY-dragging.value.y)*.3));dragging.value={x:e.clientX,y:e.clientY}}
const camera=computed(()=>project(props.scene.camera.position)), light=computed(()=>project(props.scene.light.position))
const selectedPixel=computed(()=>{const c=props.scene.camera,f=unit(difference(c.target,c.position)),r=unit(cross(f,c.up)),u=cross(r,f),h=1.4*Math.tan(c.fov*Math.PI/360);return project(c.position.map((n,i)=>n+1.4*f[i]+(2*(props.pixelX+.5)/props.width-1)*h*props.width/props.height*r[i]+(1-2*(props.pixelY+.5)/props.height)*h*u[i]) as Vec3)})
const imagePlane=computed(()=>{
 const c=props.scene.camera,f=unit(difference(c.target,c.position)),right=unit(cross(f,c.up)),up=cross(right,f)
 const halfHeight=1.4*Math.tan(c.fov*Math.PI/360),halfWidth=halfHeight*props.width/props.height
 return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>project(c.position.map((n,i)=>n+1.4*f[i]+halfWidth*x*right[i]+halfHeight*y*up[i]) as Vec3)).map(p=>`${p.x},${p.y}`).join(' ')
})
</script>
<template>
 <div class="process-scene">
 <div class="lab-controls"><LabRange v-model="yaw" label="視点回転" :min="-180" :max="180" unit="°"/><LabRange v-model="pitch" label="視点の仰角" :min="-10" :max="75" unit="°"/><LabRange v-model="zoom" label="ズーム" :min=".5" :max="1.6" :step=".05"/></div>
 <p class="process-ray-status" aria-live="off">{{activeLabel}}</p>
 <svg ref="world" class="process-world" viewBox="0 0 640 430" role="img" aria-label="CPUと同一の座標から投影した3Dシーン。ドラッグまたはスライダーで回転" @pointerdown="e=>{dragging={x:e.clientX,y:e.clientY};(e.currentTarget as Element).setPointerCapture(e.pointerId)}" @pointermove="move" @pointerup="dragging=null" @pointercancel="dragging=null" @wheel.prevent="e=>zoom=Math.max(.5,Math.min(1.6,zoom-e.deltaY*.001))">
  <defs><marker :id="arrowId" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0 10 5 0 10z" fill="context-stroke"/></marker></defs>
  <rect width="640" height="430" fill="#f2f7fb"/>
  <g v-for="o in ordered" :key="o.id"><polygon v-if="o.kind==='rectangle'" :points="polygon(o)" :fill="color(o.material.color)" fill-opacity=".48" stroke="#60768c"/><circle v-else :cx="project(o.center).x" :cy="project(o.center).y" :r="o.radius*project(o.center).scale" :fill="color(o.material.color)" :fill-opacity="o.material.kind==='glass'?.25:.9" :stroke="o.material.kind==='glass'?'#00796b':'#38546e'"/><text :x="project(o.center).x" :y="project(o.center).y" text-anchor="middle">{{o.id}}</text></g>
  <polygon :points="imagePlane" fill="#dbe8ff" fill-opacity=".6" stroke="#174ea6"/>
  <circle :cx="selectedPixel.x" :cy="selectedPixel.y" r="3" fill="#d03020"/>
  <rect :x="camera.x-8" :y="camera.y-6" width="16" height="12" fill="#174ea6"/><text :x="camera.x+10" :y="camera.y-5">Camera / 画像平面</text>
  <circle :cx="light.x" :cy="light.y" r="8" fill="#e3a400"/><text :x="light.x+10" :y="light.y">光源</text>
  <g v-for="l in lines" :key="`${pixelX}:${pixelY}:${l.event.rayId}`" :data-ray-kind="l.event.kind" :data-ray-active="l.active">
   <line :x1="l.start.x" :y1="l.start.y" :x2="l.end.x" :y2="l.end.y" :stroke="rayColors[l.event.kind]" :stroke-width="l.active?5:2.5" :stroke-dasharray="dashes[l.event.kind]" :marker-end="`url(#${arrowId})`"/>
   <circle r="5" :cx="l.end.x" :cy="l.end.y" :fill="rayColors[l.event.kind]" stroke="white" stroke-width="1.5" data-ray-particle>
    <animate begin="indefinite" attributeName="cx" :from="l.start.x" :to="l.end.x" :dur="forwardDuration"/>
    <animate begin="indefinite" attributeName="cy" :from="l.start.y" :to="l.end.y" :dur="forwardDuration"/>
   </circle>
   <text :x="(l.start.x+l.end.x)/2" :y="(l.start.y+l.end.y)/2-6">{{rayNames[l.event.kind]}} #{{l.event.rayId}} {{l.returned?'↩':''}}</text>
   <circle v-if="l.returnEvent?.color" :cx="l.start.x" :cy="l.start.y" r="7" :fill="color(l.returnEvent.color)" stroke="white" stroke-width="2" data-return-particle>
    <animate begin="indefinite" attributeName="cx" :from="l.end.x" :to="l.start.x" :dur="returnDuration"/>
    <animate begin="indefinite" attributeName="cy" :from="l.end.y" :to="l.start.y" :dur="returnDuration"/>
   </circle>
  </g>
  <g v-if="currentHit&&normalEnd"><line :x1="project(currentHit.point).x" :y1="project(currentHit.point).y" :x2="normalEnd.x" :y2="normalEnd.y" stroke="#6c399b" stroke-width="2" stroke-dasharray="3 3"/><text :x="normalEnd.x" :y="normalEnd.y">N</text></g>
 </svg>
 <p class="lab-note">青実線 Primary ／ 黄短破線 Shadow ／ 赤長破線 Reflection ／ 緑点線 Refraction。シーンは座標確認用の模式表示です。画素色はCPUレイトレーシングの結果です。</p>
 </div>
</template>
<style scoped>
.process-ray-status{min-height:2.8em;margin:.3rem 0;font-weight:600;color:#214d70}
.process-world{display:block;width:100%;border:1px solid #bdcfdf;border-radius:8px;touch-action:none}
.process-world text{font-size:12px;paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round}
</style>
