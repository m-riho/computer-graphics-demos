<script setup lang="ts">
import { computed, onUnmounted, ref, useId, watch } from 'vue'
import LabRange from './LabRange.vue'
import { slabIntersectionDetails, type Bounds, type SlabRange } from '../../packages/cg-algorithms/src/raytracing-bvh.ts'
import { pointOnRay, type Ray } from '../../packages/cg-algorithms/src/visibility-rays.ts'
import type { Vec3 } from '../../packages/cg-algorithms/src/matrix4.ts'

const names=['X','Y','Z'],colors=['#b44536','#287d48','#255da0']
const origin=ref<Vec3>([-3,-2,-1]),direction=ref<Vec3>([1,.5,.25])
const center=ref<Vec3>([0,0,0]),size=ref<Vec3>([2,2,2]),axis=ref(0),time=ref(0)
const marker=useId(),playing=ref(false)
let timer:ReturnType<typeof setInterval>|undefined
const ray=computed<Ray>(()=>({origin:origin.value,direction:direction.value}))
const bounds=computed<Bounds>(()=>({min:center.value.map((n,i)=>n-size.value[i]/2) as Vec3,max:center.value.map((n,i)=>n+size.value[i]/2) as Vec3}))
const details=computed(()=>slabIntersectionDetails(ray.value,bounds.value))
const selected=computed(()=>details.value.axes[axis.value]!)
const point=computed(()=>pointOnRay(ray.value,time.value))
const fmt=(value:number)=>value===Infinity?'+∞':value===-Infinity?'−∞':Number(value.toFixed(2)).toString()
const vector=(v:Vec3)=>`(${v.map(fmt).join(', ')})`
const rangeText=(range:SlabRange|null)=>range?`[${range.map(fmt).join(', ')}]`:'空集合'
const finiteTimes=computed(()=>details.value.axes.flatMap(a=>a.interval??[]).filter(Number.isFinite))
const timeMin=computed(()=>Math.floor(Math.min(0,...finiteTimes.value))-1)
const timeMax=computed(()=>Math.ceil(Math.max(2,...finiteTimes.value))+1)
const tx=(t:number)=>108+450*(Math.max(timeMin.value,Math.min(timeMax.value,t))-timeMin.value)/(timeMax.value-timeMin.value)
const rows=computed(()=>[
 ...details.value.axes.map(a=>({label:`${names[a.axis]} 軸`,interval:a.interval,color:colors[a.axis]})),
 {label:'XYZ 共通',interval:details.value.lineInterval,color:'#7855a1'},
 {label:'前方 t ≥ 0',interval:details.value.rayInterval,color:'#005b80'},
])
const inAxis=computed(()=>point.value[axis.value]>=selected.value.min-1e-9&&point.value[axis.value]<=selected.value.max+1e-9)
const inBox=computed(()=>point.value.every((n,i)=>n>=bounds.value.min[i]-1e-9&&n<=bounds.value.max[i]+1e-9))
const axisDomain=computed(()=>{
 const a=selected.value
 const values=[a.origin,a.min-1,a.max+1,a.origin+a.direction*timeMin.value,a.origin+a.direction*timeMax.value]
 return [Math.min(...values),Math.max(...values)]
})
const ax=(x:number)=>38+504*(x-axisDomain.value[0])/(axisDomain.value[1]-axisDomain.value[0])
function stop(){playing.value=false;if(timer)clearInterval(timer);timer=undefined}
function play(){
 if(playing.value){stop();return}
 if(time.value>=timeMax.value)time.value=timeMin.value
 playing.value=true
 timer=setInterval(()=>{time.value=Math.min(timeMax.value,Number((time.value+.1).toFixed(2)));if(time.value>=timeMax.value)stop()},80)
}
watch([origin,direction,center,size],()=>{stop();time.value=0},{deep:true})
onUnmounted(stop)
function preset(kind:string){
 stop();center.value=[0,0,0];size.value=[2,2,2];axis.value=0
 const presets:Record<string,[Vec3,Vec3]>={
  hit:[[-3,-2,-1],[1,.5,.25]],reverse:[[3,2,1],[-1,-.5,-.25]],
  miss:[[-3,0,0],[1,1,.25]],inside:[[0,0,0],[1,.5,.25]],
  parallel:[[-3,0,0],[1,0,0]],outside:[[-3,2,0],[1,0,0]],
  behind:[[3,0,0],[1,.5,.25]],touch:[[-3,1,0],[1,-1,0]],zero:[[0,0,0],[0,0,0]],
 }
 ;[origin.value,direction.value]=presets[kind]!
 if(kind==='parallel'||kind==='outside')axis.value=1
 time.value=0
}
// 以下は座標の投影だけ。交差区間は共有関数の結果を使用する。
const corners=computed(()=>Array.from({length:8},(_,i)=>[0,1,2].map(a=>i&(1<<a)?bounds.value.max[a]:bounds.value.min[a]) as Vec3))
const edges=Array.from({length:8},(_,i)=>[0,1,2].filter(a=>!(i&(1<<a))).map(a=>[i,i|(1<<a)])).flat()
const planes=computed(()=>[selected.value.min,selected.value.max].map(value=>{
 const other=[0,1,2].filter(i=>i!==axis.value)
 return [[-1,-1],[1,-1],[1,1],[-1,1]].map(pair=>{
  const p=[...center.value] as Vec3;p[axis.value]=value
  other.forEach((a,i)=>{p[a]=center.value[a]+pair[i]*(size.value[a]/2+.6)})
  return p
 })
}))
const raw=(p:Vec3)=>({x:p[0]-.6*p[2],y:-p[1]+.38*p[2]})
const axisTips:Vec3[]=[[2.5,0,0],[0,2.5,0],[0,0,2.5]]
const fit=computed(()=>{
 const pts=[...corners.value,...planes.value.flat(),origin.value,...axisTips,[0,0,0] as Vec3,pointOnRay(ray.value,timeMin.value),pointOnRay(ray.value,timeMax.value)].map(raw)
 const minX=Math.min(...pts.map(p=>p.x)),maxX=Math.max(...pts.map(p=>p.x))
 const minY=Math.min(...pts.map(p=>p.y)),maxY=Math.max(...pts.map(p=>p.y))
 return {x:(minX+maxX)/2,y:(minY+maxY)/2,scale:Math.min(470/Math.max(1,maxX-minX),250/Math.max(1,maxY-minY))}
})
function project(p:Vec3){const r=raw(p),f=fit.value;return {x:290+(r.x-f.x)*f.scale,y:170+(r.y-f.y)*f.scale}}
const polygon=(points:Vec3[])=>points.map(p=>{const v=project(p);return `${v.x},${v.y}`}).join(' ')
const rayBack=computed(()=>project(pointOnRay(ray.value,timeMin.value))),rayEnd=computed(()=>project(pointOnRay(ray.value,timeMax.value)))
const entry=computed(()=>details.value.rayInterval?project(pointOnRay(ray.value,details.value.rayInterval[0])):null)
const exit=computed(()=>details.value.rayInterval?project(pointOnRay(ray.value,details.value.rayInterval[1])):null)
const verdict=computed(()=>!details.value.valid?'方向 D = (0, 0, 0)：レイの方向を指定してください':details.value.rayInterval?'交差あり':details.value.lineInterval?'交差なし：共通区間が始点より後方（t < 0）':'交差なし：XYZの共通区間が空集合')
</script>
<template>
 <div class="slab-lab" data-slab-lab>
  <p>Slab（スラブ）は、座標軸に垂直な2つの平面に挟まれた領域です。箱をX・Y・Zの3つのslabとして調べます。</p>
  <div class="slab-buttons"><button v-for="(label,key) in {hit:'交差する',reverse:'負の方向',miss:'区間が重ならない',inside:'箱の内部から',parallel:'平行・内側',outside:'平行・外側',behind:'後方だけ',touch:'1点で接触',zero:'方向がゼロ'}" :key="key" @click="preset(key)">{{label}}</button></div>
  <div class="slab-inputs">
   <fieldset><legend>レイの始点 O</legend><LabRange v-for="(name,i) in names" :key="name" v-model="origin[i]" :label="`O.${name.toLowerCase()}`" :min="-4" :max="4" :step=".25"/></fieldset>
   <fieldset><legend>レイの方向 D</legend><LabRange v-for="(name,i) in names" :key="name" v-model="direction[i]" :label="`D.${name.toLowerCase()}`" :min="-2" :max="2" :step=".25"/></fieldset>
  </div>
  <details><summary>箱の位置・大きさを変更</summary><div class="slab-inputs"><fieldset><legend>箱の中心</legend><LabRange v-for="(name,i) in names" :key="name" v-model="center[i]" :label="`箱の中心 ${name}`" :min="-2" :max="2" :step=".25"/></fieldset><fieldset><legend>箱の各辺の長さ</legend><LabRange v-for="(name,i) in names" :key="name" v-model="size[i]" :label="`箱の幅 ${name}`" :min=".5" :max="4" :step=".25"/></fieldset></div></details>
  <section class="slab-panel" aria-label="1軸のSlab">
   <h3>① 1つの軸に着目する</h3>
   <div class="slab-buttons" role="group" aria-label="着目する軸"><button v-for="(name,i) in names" :key="name" :aria-pressed="axis===i" @click="axis=i">{{name}}軸</button></div>
   <p>{{names[axis]}} 座標だけを見ると、範囲は <strong>{{fmt(selected.min)}} ≤ {{names[axis].toLowerCase()}} ≤ {{fmt(selected.max)}}</strong>。帯の中にいるtの区間を求めます。</p>
   <svg viewBox="0 0 580 155" role="img" :aria-label="`${names[axis]}軸上のslabとO、P(t)の位置`">
    <rect :x="ax(selected.min)" y="34" :width="ax(selected.max)-ax(selected.min)" height="97" :fill="colors[axis]" fill-opacity=".13"/>
    <line x1="24" x2="556" y1="101" y2="101" stroke="#70859b"/>
    <g v-for="(value,i) in [selected.min,selected.max]" :key="i"><line :x1="ax(value)" :x2="ax(value)" y1="33" y2="129" :stroke="colors[axis]" stroke-width="2"/><text :x="ax(value)" y="148" text-anchor="middle">{{i?'最大':'最小'}} {{fmt(value)}}</text></g>
    <circle :cx="ax(selected.origin)" cy="101" r="5" fill="#304f6e"/><text :x="ax(selected.origin)" y="86" text-anchor="middle">O = {{fmt(selected.origin)}}</text>
    <circle :cx="ax(point[axis])" cy="50" r="7" :fill="inAxis?'#008174':'#b44536'"/><text :x="ax(point[axis])" y="20" text-anchor="middle">P(t) = {{fmt(point[axis])}}</text>
    <line :x1="ax(point[axis])" :x2="ax(point[axis])" y1="58" y2="101" stroke="#70859b" stroke-dasharray="3 3"/>
   </svg>
   <div class="slab-formula" data-slab-axis>
    <p><strong>P{{names[axis].toLowerCase()}}(t) = O{{names[axis].toLowerCase()}} + t D{{names[axis].toLowerCase()}} = {{fmt(selected.origin)}} + t × ({{fmt(selected.direction)}})</strong></p>
    <template v-if="selected.planeTimes">
     <p>最小面とのt：({{fmt(selected.min)}} − ({{fmt(selected.origin)}})) / ({{fmt(selected.direction)}}) = {{fmt(selected.planeTimes[0])}}</p>
     <p>最大面とのt：({{fmt(selected.max)}} − ({{fmt(selected.origin)}})) / ({{fmt(selected.direction)}}) = {{fmt(selected.planeTimes[1])}}</p>
     <p><strong>入口 = {{fmt(selected.interval![0])}} ／ 出口 = {{fmt(selected.interval![1])}}</strong>。2つのtを小さい順に並べます。</p>
     <p v-if="selected.direction<0">Dが負なので、最大面から入り、最小面から出ます。</p>
    </template>
    <p v-else>{{selected.status==='parallel-inside'?'D = 0でこの座標は変わりません。始点が範囲内なので、この軸はtを制限しません。':'D = 0でこの座標は変わりません。始点が範囲外なので、このslabには入れません。'}} 0では割りません。</p>
    <strong>{{names[axis]}}軸の区間：{{rangeText(selected.interval)}}</strong>
   </div>
  </section>
  <div class="slab-time"><LabRange v-model="time" label="レイ上の位置 t" :min="timeMin" :max="timeMax" :step=".1"/><button @click="play" :disabled="!details.valid">{{playing?'停止':'tを動かす'}}</button><button @click="stop();time=0">始点 t=0へ</button></div>
  <p>共通のtで、1軸の点と下の3Dの点が一緒に動きます。<strong>P(t) = {{vector(point)}}</strong>。Dは単位ベクトルに限定していないため、tは距離そのものとは限りません。</p>
  <section class="slab-panel" aria-label="XYZのSlab">
   <h3>② XYZの3軸を同時に満たす区間を探す</h3>
   <div class="slab-views">
    <figure><figcaption>箱とレイ（3Dの斜投影）</figcaption>
     <svg viewBox="0 0 580 340" role="img" aria-label="XYZの箱、選択軸の2つの境界面、レイと交差区間">
      <defs><marker :id="marker" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 10 5 0 10z" fill="context-stroke"/></marker></defs>
      <g v-for="(tip,i) in axisTips" :key="i"><line :x1="project([0,0,0]).x" :y1="project([0,0,0]).y" :x2="project(tip).x" :y2="project(tip).y" :stroke="colors[i]" :marker-end="`url(#${marker})`"/><text :x="project(tip).x+7" :y="project(tip).y-7" :fill="colors[i]">{{names[i]}}</text></g>
      <polygon v-for="(plane,i) in planes" :key="i" :points="polygon(plane)" :fill="colors[axis]" fill-opacity=".1" :stroke="colors[axis]" stroke-dasharray="4 3"/>
      <line v-for="(edge,i) in edges" :key="i" :x1="project(corners[edge[0]]).x" :y1="project(corners[edge[0]]).y" :x2="project(corners[edge[1]]).x" :y2="project(corners[edge[1]]).y" stroke="#536f88" stroke-width="2"/>
      <line :x1="rayBack.x" :y1="rayBack.y" :x2="project(origin).x" :y2="project(origin).y" stroke="#8997a6" stroke-width="2" stroke-dasharray="5 4"/>
      <line :x1="project(origin).x" :y1="project(origin).y" :x2="rayEnd.x" :y2="rayEnd.y" stroke="#334b6f" stroke-width="2.5" :marker-end="`url(#${marker})`"/>
      <line v-if="entry&&exit" :x1="entry.x" :y1="entry.y" :x2="exit.x" :y2="exit.y" stroke="#008174" stroke-width="6"/>
      <circle v-if="entry" :cx="entry.x" :cy="entry.y" r="5" fill="#008174"/>
      <circle :cx="project(origin).x" :cy="project(origin).y" r="5" fill="#334b6f"/><text :x="project(origin).x+7" :y="project(origin).y-8">O</text>
      <circle :cx="project(point).x" :cy="project(point).y" r="7" :fill="inBox?'#008174':'#b44536'" stroke="white" stroke-width="2"/><text :x="project(point).x+9" :y="project(point).y+19">P(t)</text>
     </svg>
     <p>{{names[axis]}}軸の2平面を色付きで表示。緑の太線は箱の内部にある前方レイ。灰破線は後方の直線です。</p>
    </figure>
    <figure><figcaption>各軸の区間を、同じtの目盛で比較</figcaption>
     <svg viewBox="0 0 580 340" role="img" aria-label="X、Y、Z、XYZ共通区間と前方区間の比較">
      <rect x="108" y="30" :width="tx(0)-108" height="274" fill="#eef0f3"/>
      <line :x1="tx(0)" :x2="tx(0)" y1="26" y2="306" stroke="#65798c" stroke-dasharray="3 4"/><text :x="tx(0)" y="18" text-anchor="middle">t = 0</text>
      <g v-for="(row,i) in rows" :key="row.label">
       <text x="3" :y="56+i*53">{{row.label}}</text><line x1="108" x2="558" :y1="51+i*53" :y2="51+i*53" stroke="#c7d4df"/>
       <template v-if="row.interval&&details.valid"><line :x1="tx(row.interval[0])" :x2="tx(row.interval[1])" :y1="51+i*53" :y2="51+i*53" :stroke="row.color" stroke-width="9" stroke-linecap="round"/><circle v-if="row.interval[0]===row.interval[1]" :cx="tx(row.interval[0])" :cy="51+i*53" r="6" :fill="row.color"/></template>
       <text x="108" :y="72+i*53" class="slab-small">{{details.valid?rangeText(row.interval):'方向が未定義'}}</text>
      </g>
      <line :x1="tx(time)" :x2="tx(time)" y1="28" y2="295" stroke="#d56b00" stroke-width="2"/>
      <text x="108" y="329">{{fmt(timeMin)}}</text><text x="558" y="329" text-anchor="end">{{fmt(timeMax)}}</text><text :x="tx(time)" y="311" text-anchor="middle" fill="#a44900">t={{fmt(time)}}</text>
     </svg>
     <dl class="slab-ranges"><div v-for="row in rows" :key="row.label" :style="{borderLeftColor:row.color}"><dt>{{row.label}}</dt><dd>{{details.valid?rangeText(row.interval):'方向が未定義'}}</dd></div></dl>
     <p>負のtは始点より後方。最後に <strong>[0, +∞]</strong> と重ね、レイが前方で箱に当たるかを決めます。</p>
    </figure>
   </div>
   <div class="slab-formula" data-raytracing-result>
    <p>XYZの入口：<strong>max(tX入口, tY入口, tZ入口)</strong><br>XYZの出口：<strong>min(tX出口, tY出口, tZ出口)</strong></p>
    <p>XYZの共通区間：{{rangeText(details.lineInterval)}}<br>前方 t ≥ 0との共通区間：<strong>{{rangeText(details.rayInterval)}}</strong></p>
    <strong data-slab-verdict>{{verdict}}</strong>
    <p v-if="details.rayInterval">入口 t = {{fmt(details.rayInterval[0])}} ／ 出口 t = {{fmt(details.rayInterval[1])}}<br>入口 P = {{vector(pointOnRay(ray,details.rayInterval[0]))}} ／ 出口 P = {{vector(pointOnRay(ray,details.rayInterval[1]))}}</p>
    <p>入口 ≤ 出口なら交差。等しい場合も「1点で接触」として含めます。平行な軸の空集合が1つでもあれば交差しません。</p>
   </div>
  </section>
 </div>
</template>
<style scoped>
.slab-lab{font-size:.95rem}.slab-lab p{line-height:1.6}.slab-buttons,.slab-time{display:flex;gap:.45rem;flex-wrap:wrap;align-items:center;margin:.6rem 0}.slab-time .lab-range{flex:1;min-width:200px}button{font:inherit;padding:.4rem .65rem;border:1px solid #9cb6cc;border-radius:5px;background:#fff;color:#16496d;cursor:pointer}button[aria-pressed=true]{background:#1c608a;color:#fff}button:disabled{opacity:.5;cursor:default}.slab-inputs,.slab-views{display:grid;grid-template-columns:1fr 1fr;gap:1rem}.slab-inputs fieldset{min-width:0;border:1px solid #c5d7e6;border-radius:6px;padding:.6rem}.slab-inputs .lab-range{margin:.4rem 0}.slab-panel{margin:1rem 0;padding:.9rem;border:1px solid #bbd0e3;border-radius:6px}.slab-panel h3{margin:0 0 .6rem;font-size:1.1rem}.slab-lab svg{display:block;width:100%;background:#f7fafc;border-radius:6px}.slab-lab svg text{font-size:14px;fill:#29475f}.slab-lab svg .slab-small{font-size:13px}.slab-formula{background:#edf5fb;border-left:4px solid #2776a4;padding:.7rem;overflow-wrap:anywhere}.slab-formula p{margin:.35rem 0}.slab-views figure{margin:0;min-width:0}.slab-views figcaption{font-weight:600;margin:.4rem 0}.slab-views figure p{font-size:.85rem}.slab-lab details{margin:.6rem 0}.slab-lab summary{cursor:pointer}.slab-ranges{margin:.5rem 0}.slab-ranges>div{display:flex;justify-content:space-between;gap:.5rem;border-left:4px solid;padding:.2rem .5rem;background:#f3f7fb;margin:.2rem 0}.slab-ranges dt{font-weight:600}.slab-ranges dd{margin:0}.slab-lab svg text{font-size:17px}.slab-lab svg .slab-small{font-size:16px}
@media(max-width:650px){.slab-inputs,.slab-views{grid-template-columns:1fr}.slab-panel{padding:.6rem}.slab-lab svg text{font-size:24px}.slab-lab svg .slab-small{font-size:20px}}
</style>
