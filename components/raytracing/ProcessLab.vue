<script setup lang="ts">
import { computed, onUnmounted, ref, shallowRef, watch, watchPostEffect } from 'vue'
import LabRange from './LabRange.vue'
import ProcessSceneView from './ProcessScene.vue'
import {createProcessScene,tracePixel,evaluateRayPrediction,getVisibleTraceState,type ProcessPreset,type ProcessRayKind,type ProcessTrace} from '../../packages/cg-algorithms/src/raytracing-process.ts'
import type { Vec3 } from '../../packages/cg-algorithms/src/matrix4.ts'
const preset=ref<ProcessPreset>('mirror'),depth=ref(2),speed=ref(4),resolution=ref(32),mode=ref('pixel')
const width=computed(()=>resolution.value),height=computed(()=>resolution.value*3/4)
const px=ref(16),py=ref(12),cursor=ref(0),running=ref(false),autoStop=ref(true)
const scene=computed(()=>createProcessScene(preset.value))
// 選択画素の学習と、全画像の走査を別の状態として保持する。
const imageTrace=shallowRef<ProcessTrace|null>(null),imageIndex=ref(0),imageCursor=ref(0)
const showingImage=computed(()=>mode.value==='image'&&imageTrace.value!==null)
const displayX=computed(()=>showingImage.value?imageIndex.value%width.value:px.value)
const displayY=computed(()=>showingImage.value?Math.floor(imageIndex.value/width.value):py.value)
const trace=computed(()=>showingImage.value?imageTrace.value!:tracePixel(scene.value,px.value,py.value,width.value,height.value,{maxDepth:depth.value}))
const displayCursor=computed(()=>showingImage.value?imageCursor.value:cursor.value)
const state=computed(()=>getVisibleTraceState(trace.value.events,displayCursor.value))
const current=computed(()=>trace.value.events[displayCursor.value])
// 発射済みレイの描画終点だけを渡す。未発射の子レイや予測の答えは表示しない。
const rayEndpoints=computed(()=>trace.value.events.filter(e=>(e.type==='hit'||e.type==='shadow')&&e.hit).map(e=>({rayId:e.rayId,point:e.hit!.point})))
// 1画素の所要時間を速度に合わせる。各イベントには最低1フレームを確保。
const imageStepMs=computed(()=>{
 const event=current.value
 const secondary=event.kind==='reflection'||event.kind==='refraction'
 const completedPath=event.type==='pixel'&&trace.value.events.some(e=>e.type==='spawn'&&(e.kind==='reflection'||e.kind==='refraction'))
 // 二次レイと、その画素の完成経路を目で追える時間を確保する。
 return Math.max(16,1000/speed.value/trace.value.events.length,secondary||completedPath?800/speed.value:0)
})
const shownKinds=ref<ProcessRayKind[]>(['primary','shadow','reflection','refraction'])
const selected=ref<('shadow'|'reflection'|'refraction'|'none')[]>([]),submitted=ref(false),directionAnswer=ref(''),advanced=ref(false),directionSubmitted=ref(false)
const history=ref<{event:number;correct:boolean;answer:string;direction?:boolean}[]>([])
const predictions=computed(()=>history.value.filter(h=>h.event<=cursor.value))
const quiz=computed(()=>mode.value==='pixel'&&autoStop.value&&current.value?.type==='predict')
const directionTarget=computed(()=>current.value?.children?.find(c=>c.kind==='refraction')??current.value?.children?.find(c=>c.kind==='reflection'))
const predictionPending=computed(()=>Boolean(quiz.value&&(!submitted.value||(advanced.value&&directionTarget.value&&!directionSubmitted.value))))
const directionCandidates=computed(()=>{const d=directionTarget.value?.ray.direction??[0,1,0];const candidates=[d,[-d[0],-d[1],-d[2]],[d[1],-d[0],d[2]]];const shift=(current.value?.rayId??0)%3;return candidates.map((_,i)=>({vector:candidates[(i+shift)%3] as Vec3,correct:(i+shift)%3===0}))})
const vector=(v?:Vec3)=>v?`(${v.map(n=>n.toFixed(3)).join(', ')})`:'—'
const cssColor=(v:Vec3)=>`rgb(${v.map(n=>Math.round(255*Math.min(1,Math.max(0,n))**(1/2.2))).join(',')})`
let timer:ReturnType<typeof setInterval>|undefined
const canvas=ref<HTMLCanvasElement>(),generated=ref<Vec3[]>([]),imageRunning=ref(false),elapsed=ref(0)
let imageTimer:ReturnType<typeof setTimeout>|undefined,startTime=0
function stop(){running.value=false;if(timer)clearInterval(timer);timer=undefined}
function stopImage(){if(imageRunning.value)elapsed.value=performance.now()-startTime;imageRunning.value=false;if(imageTimer)clearTimeout(imageTimer);imageTimer=undefined}
function reset(){stop();stopImage();cursor.value=0;submitted.value=false;selected.value=[];directionAnswer.value='';history.value=[];generated.value=[];elapsed.value=0;imageTrace.value=null;imageCursor.value=0;imageIndex.value=0}
function next(){if(predictionPending.value){stop();return}if(cursor.value<trace.value.events.length-1){cursor.value++;submitted.value=false;selected.value=[];directionAnswer.value=''}else stop();if(quiz.value)stop()}
function play(){if(running.value){stop();return}if(predictionPending.value)return;running.value=true;timer=setInterval(next,1000/speed.value)}
function back(){stop();cursor.value=Math.max(0,cursor.value-1);submitted.value=false;selected.value=[];directionAnswer.value='';history.value=history.value.filter(h=>h.event<cursor.value)}
function submit(){const correct=evaluateRayPrediction(current.value.children??[],selected.value);history.value=history.value.filter(h=>h.event!==cursor.value);history.value.push({event:cursor.value,correct,answer:selected.value.join(', '),direction:undefined});submitted.value=true}
function submitDirection(){const answer=history.value.find(h=>h.event===cursor.value);if(answer)answer.direction=directionAnswer.value!==''&&Boolean(directionCandidates.value[Number(directionAnswer.value)]?.correct);directionSubmitted.value=true}
watch(cursor,()=>{directionSubmitted.value=false})
function finish(){stop();if(autoStop.value){while(cursor.value<trace.value.events.length-1){if(predictionPending.value)return;next();if(quiz.value)return}}else cursor.value=trace.value.events.length-1}
function startImagePixel(){
 imageIndex.value=generated.value.length
 imageTrace.value=tracePixel(scene.value,imageIndex.value%width.value,Math.floor(imageIndex.value/width.value),width.value,height.value,{maxDepth:depth.value})
 imageCursor.value=0
}
function advanceImage(){
 if(!imageRunning.value)return
 if(imageCursor.value===imageTrace.value!.events.length-1){
  startImagePixel()
 }else{
  imageCursor.value++
  // 色が親へ戻り、pixelイベントに到達した時点でだけ画像へ書き込む。
  if(imageTrace.value!.events[imageCursor.value].type==='pixel')generated.value.push(imageTrace.value!.color)
 }
 elapsed.value=performance.now()-startTime
 if(generated.value.length===width.value*height.value){stopImage();return}
 imageTimer=setTimeout(advanceImage,imageStepMs.value)
}
function generate(){
 if(imageRunning.value||generated.value.length===width.value*height.value)return
 stop()
 if(!imageTrace.value)startImagePixel()
 imageRunning.value=true
 startTime=performance.now()-elapsed.value
 imageTimer=setTimeout(advanceImage,imageStepMs.value)
}
function choose(e:MouseEvent){if(mode.value==='image')return;const b=(e.currentTarget as HTMLCanvasElement).getBoundingClientRect();px.value=Math.min(width.value-1,Math.max(0,Math.floor((e.clientX-b.left)/b.width*width.value)));py.value=Math.min(height.value-1,Math.max(0,Math.floor((e.clientY-b.top)/b.height*height.value)))}
watch([preset,depth,resolution],()=>{px.value=Math.floor(width.value/2);py.value=Math.floor(height.value/2);reset()})
watch([px,py],()=>{stop();cursor.value=0;submitted.value=false;selected.value=[];directionAnswer.value='';history.value=[]})
watch(mode,()=>{stop();stopImage();cursor.value=0;submitted.value=false;directionSubmitted.value=false;selected.value=[];directionAnswer.value='';history.value=[]})
watch(speed,()=>{if(running.value){stop();play()}})
watchPostEffect(()=>{const c=canvas.value?.getContext('2d');if(!c)return;c.fillStyle='#e4edf5';c.fillRect(0,0,width.value*10,height.value*10);(mode.value==='image'?generated.value:[]).forEach((color,i)=>{c.fillStyle=cssColor(color);c.fillRect(i%width.value*10,Math.floor(i/width.value)*10,10,10)});if(state.value.pixelColor){c.fillStyle=cssColor(state.value.pixelColor);c.fillRect(displayX.value*10,displayY.value*10,10,10)}c.strokeStyle='#c4321d';c.lineWidth=2;c.strokeRect(displayX.value*10+1,displayY.value*10+1,8,8)})
onUnmounted(()=>{stop();stopImage()})
const labels:Record<string,string>={spawn:'レイを生成',hit:'最短交点を選択',predict:'次のレイを予測',shadow:'光源への遮蔽判定',miss:'背景に到達',return:'再帰関数から色を返す',pixel:'画素色が確定'}
</script>
<template>
 <div data-process-lab>
 <div class="lab-controls">
  <label class="lab-select">プリセット<select v-model="preset" aria-label="プリセット"><option value="mirror">鏡面（最初の例）</option><option value="shadow">遮蔽のある拡散面</option><option value="glass">ガラス</option><option value="tir">全反射（球内部のカメラ）</option></select></label>
  <label class="lab-select">モード<select v-model="mode" aria-label="モード"><option value="pixel">A：1画素を追う</option><option value="image">B：画像全体を生成</option></select></label>
  <LabRange v-model="depth" label="最大再帰深さ" :min="0" :max="4"/>
  <LabRange v-model="speed" :label="mode==='image'?'速度（画素/秒・目安）':'速度（ステップ/秒）'" :min="1" :max="16"/>
  <label class="lab-select">解像度<select v-model.number="resolution" aria-label="解像度"><option :value="16">16×12</option><option :value="32">32×24</option><option :value="64">64×48</option></select></label>
 </div>
 <div class="process-buttons"><button @click="play" :disabled="mode==='image'||predictionPending">{{running?'一時停止':'再生'}}</button><button @click="next" :disabled="mode==='image'||predictionPending">1ステップ進む</button><button @click="back" :disabled="mode==='image'||cursor===0">1ステップ戻る</button><button @click="reset">最初から</button><button @click="finish" :disabled="mode==='image'||predictionPending">最後の色まで</button></div>
 <label v-if="mode==='pixel'" class="lab-check"><input v-model="autoStop" type="checkbox"/>予測で自動停止</label>
 <p v-if="mode==='pixel'" class="lab-note">「最後の色まで」も予測がONなら交点で止まります。Shadow Rayの順番は実装上の計算順序で、物理的な光の伝播順序ではありません。</p>
 <p v-else class="lab-note">「全画像を生成」で左上から1画素ずつレイを追います。色が戻った画素から画像に反映し、赤枠と3D表示が同じ画素を示します。生成中は予測で停止しません。速度は目安で、反射・屈折の区間と完成した経路は少し長く表示します。背景だけに向かう画素では反射・屈折は生じません。</p>
 <div v-if="quiz" class="process-quiz" data-prediction>
  <h3>次はどのレイが必要か？（複数選択可）</h3>
  <p>材質：{{current.hit?.object.material.kind}} ／ 深さ {{current.depth}} / {{depth}}。この交点から最終的に必要な集合を選びます。</p>
  <div class="process-choices"><label v-for="(name,key) in {shadow:'Shadow Ray',reflection:'Reflection Ray',refraction:'Refraction Ray',none:'追加のレイなし'}" :key="key"><input v-model="selected" type="checkbox" :value="key" :disabled="submitted"/>{{name}}</label></div>
  <label class="lab-check"><input v-model="advanced" type="checkbox" :disabled="submitted"/>方向も予測する（発展）</label>
  <label v-if="advanced&&submitted&&directionTarget" class="lab-select">{{directionTarget.kind}} はどちらへ進む？<select v-model="directionAnswer" :disabled="directionSubmitted" aria-label="方向予測"><option value="">選択</option><option v-for="(c,i) in directionCandidates" :key="i" :value="String(i)">{{String.fromCharCode(65+i)}} {{vector(c.vector)}}</option></select></label>
  <button v-if="!submitted" @click="submit">予測を確定</button>
  <div v-else role="status"><strong>{{predictions.at(-1)?.correct?'正解です':'計算結果と比較しましょう'}}</strong><p>必要な集合：{{current.children?.map(c=>c.kind).join(' + ')||'追加のレイなし'}}。次に発射する1本：{{current.children?.[0]?.kind??'なし'}}。</p><p>{{current.terminal?'深さ上限なので新しいレイを生成せず、終端の局所項を返します。':current.totalInternalReflection?'Snellの法則に実数の屈折方向がなく、全反射になります。':current.hit?.object.material.kind==='glass'?'Fresnelの割合で反射・透過を合成します。':'局所照明には光源への可視性、鏡面寄与には反射先の色が必要です。'}}</p><button v-if="advanced&&directionTarget&&!directionSubmitted" @click="submitDirection">方向予測を確定</button><p v-if="advanced&&!directionTarget">この場面には、方向予測の対象となる反射・屈折レイがありません。</p><p v-if="advanced&&directionTarget&&directionSubmitted">方向の正解：{{vector(directionTarget.ray.direction)}}（{{predictions.at(-1)?.direction?'予測一致':'ベクトル式と比較'}}）</p><button @click="next" :disabled="advanced&&Boolean(directionTarget)&&!directionSubmitted">続ける</button></div>
 </div>
 <div class="process-legend"><label v-for="kind in ['primary','shadow','reflection','refraction']" :key="kind"><input v-model="shownKinds" type="checkbox" :value="kind"/>{{kind}}を表示</label></div>
 <div class="process-layout">
 <ProcessSceneView :scene="scene" :events="state.events" :ray-endpoints="rayEndpoints" :kinds="shownKinds" :width="width" :height="height" :pixel-x="displayX" :pixel-y="displayY" :paused="mode==='image'&&!imageRunning" :event-seconds="mode==='image'?imageStepMs/1000:undefined"/>
 <div class="process-panels">
  <section class="process-panel"><h3>画像平面・画素色</h3>
   <div v-if="mode==='pixel'" class="lab-controls"><LabRange v-model="px" label="画素 x" :min="0" :max="width-1"/><LabRange v-model="py" label="画素 y" :min="0" :max="height-1"/></div>
   <p v-if="mode==='image'" data-image-pixel>表示中の画素 ({{displayX}}, {{displayY}}) · 左上が (0, 0)</p>
   <canvas ref="canvas" :width="width*10" :height="height*10" class="process-image" role="img" :aria-label="mode==='image'?'生成中の画像平面。赤枠が表示中の画素、灰色は未確定':'クリックで選択する画像平面。灰色は未計算'" @click="choose"/>
   <p data-pixel-status>{{state.pixelColor?'表示中の画素が確定：'+vector(state.pixelColor):'表示中の画素は未確定（灰色）'}}<span v-if="state.pixelColor" class="process-swatch" :style="{background:cssColor(state.pixelColor)}"/></p>
   <div v-if="mode==='image'" class="process-buttons"><button @click="generate" :disabled="imageRunning||generated.length===width*height">{{imageTrace?'生成を再開':'全画像を生成'}}</button><button @click="stopImage" :disabled="!imageRunning">生成を停止</button></div>
   <p v-if="mode==='image'" data-image-progress>{{generated.length}} / {{width*height}}画素 · {{elapsed.toFixed(0)}} ms · {{generated.length===width*height?'完了':imageRunning?'生成中':imageTrace?'一時停止':'未開始'}}</p>
  </section>
  <section aria-label="計算過程" class="process-panel" data-raytracing-result>
   <h3>{{displayCursor+1}} / {{trace.events.length}}：{{labels[current.type]}}</h3>
   <p>{{current.kind}} #{{current.rayId}} ／ 親 {{current.parentId??'Camera'}} ／ 深さ {{current.depth}}</p>
   <p>始点 {{vector(current.ray.origin)}}<br>方向 {{vector(current.ray.direction)}}</p>
   <template v-if="current.hit"><p>交点 {{current.hit.objectId}}：{{vector(current.hit.point)}}<br>t = {{current.hit.t.toFixed(4)}}<br>法線 {{vector(current.hit.normal)}}</p></template>
   <p v-if="current.type==='shadow'">Shadow Ray：{{current.blocked?'遮蔽あり':'光源が見える'}}。光源までの有限区間のみ判定。</p>
   <p v-if="current.weights && current.type!=='hit' && (current.type!=='predict'||submitted)">寄与重み：局所 {{current.weights.local.toFixed(3)}} / 反射 {{current.weights.reflection.toFixed(3)}} / 透過 {{current.weights.refraction.toFixed(3)}}</p>
   <template v-if="current.contributions"><p>局所項 {{vector(current.contributions.local)}}<br>反射項 {{vector(current.contributions.reflection)}}<br>透過項 {{vector(current.contributions.refraction)}}</p></template>
   <p v-if="current.color">返す線形RGB：{{vector(current.color)}}</p>
  </section>
 </div>
 </div>
 <section class="process-panel"><h3>レイツリー／呼出し履歴（表示済みのイベントのみ）</h3><ul class="process-tree"><li v-for="e in state.spawnedRays" :key="e.rayId" :style="{paddingLeft:Math.min(e.depth,4)*.7+'rem'}">#{{e.rayId}} {{e.kind}} ← {{e.parentId===null?'Camera':'#'+e.parentId}}<span v-if="state.returnedRays.find(r=>r.rayId===e.rayId)"> ↩ {{vector(state.returnedRays.find(r=>r.rayId===e.rayId)?.color)}}</span><span v-else>{{e.kind==='shadow'?'（可視性の問合せ）':'（計算中）'}}</span></li></ul></section>
 <details><summary>予測の振り返り：{{predictions.length}}回 / 正解 {{predictions.filter(h=>h.correct).length}}回</summary><ol><li v-for="(h,i) in predictions" :key="i">ステップ {{h.event+1}}：{{h.answer||'未選択'}} → {{h.correct?'正解':'比較して学習'}}</li></ol><p>記録はこの画面内だけです。外部送信・個人情報の収集は行いません。</p></details>
 <p class="lab-note">レイの前進は光を逆向きに追う計算上の操作です。戻る色は再帰関数の戻り値であり、物理的に色がカメラへ逆流する意味ではありません。局所・反射・透過の重みの合計は1以下。深さ上限では追加レイなしの環境項を用います。非吸収・非入れ子のガラスと理想鏡面を扱う教育用モデルで、厳密な光輸送全体ではありません。</p>
 </div>
</template>
<style scoped>
.lab-controls>.lab-select{align-items:flex-start;flex-direction:column}.process-buttons,.process-choices,.process-legend{display:flex;flex-wrap:wrap;gap:.5rem;margin:.6rem 0}
button{font:inherit;border:1px solid #91adc4;border-radius:5px;padding:.4rem .6rem;background:#fff;color:#214d70;cursor:pointer}button:disabled{opacity:.5;cursor:default}
.process-quiz{border:2px solid #806020;border-radius:8px;background:#fff9e8;padding:1rem;margin:.8rem 0}.process-quiz h3{margin:0 0 .4rem;font-size:1.05rem}
.process-layout{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:.7rem;align-items:start}.process-panels{display:grid;grid-template-columns:1fr;gap:.4rem}.process-panels .process-image{max-width:17rem;display:block;margin:auto}.process-layout :deep(.process-scene){position:sticky;top:1rem}.process-panel{min-width:0;border:1px solid #bdd0df;border-radius:6px;padding:.7rem;margin:.5rem 0;overflow-wrap:anywhere}.process-panel h3{font-size:1rem;margin:0}.process-panel p{font-size:.88rem;margin:.4rem 0}.process-image{width:100%;height:auto;image-rendering:pixelated;cursor:crosshair}.process-swatch{display:inline-block;width:1.5rem;height:1.5rem;border:1px solid #58748b;vertical-align:middle;margin-left:.5rem}.process-tree{list-style:none;padding:0;max-height:15rem;overflow:auto;font-size:.85rem}.process-tree li{border-left:2px solid #9bb3c8;margin:.25rem 0}.process-legend{font-size:.8rem}
@media(max-width:650px){.process-layout{grid-template-columns:1fr}.process-layout :deep(.process-scene){position:static}.process-panels{grid-template-columns:1fr}.process-choices{flex-direction:column}.lab-select{flex-wrap:wrap}.lab-select select{max-width:100%}}
</style>
