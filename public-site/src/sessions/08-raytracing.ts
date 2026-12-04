import type { CourseSession, Topic } from '../session-model.ts'
import { raytracingDemos, type RaytracingDemoId } from '../../../components/raytracing/raytracing-registry.ts'

import shadows from '../../../packages/cg-algorithms/src/raytracing-shadows.ts?raw'
import intersections from '../../../packages/cg-algorithms/src/raytracing-intersections.ts?raw'
import rays from '../../../packages/cg-algorithms/src/visibility-rays.ts?raw'
import raster from '../../../packages/cg-algorithms/src/visibility-raster.ts?raw'
import bvh from '../../../packages/cg-algorithms/src/raytracing-bvh.ts?raw'
import optics from '../../../packages/cg-algorithms/src/raytracing-optics.ts?raw'
import advancedShading from '../../../packages/cg-algorithms/src/shading-advanced.ts?raw'
import recursive from '../../../packages/cg-algorithms/src/raytracing-recursive.ts?raw'

import pointAreaLight from '../../../examples/08-raytracing/point-area-light.ts?raw'
import { runExample as runPointAreaLight } from '../../../examples/08-raytracing/point-area-light.ts'
import umbraPenumbra from '../../../examples/08-raytracing/umbra-penumbra.ts?raw'
import { runExample as runUmbraPenumbra } from '../../../examples/08-raytracing/umbra-penumbra.ts'
import shadowRay from '../../../examples/08-raytracing/shadow-ray.ts?raw'
import { runExample as runShadowRay } from '../../../examples/08-raytracing/shadow-ray.ts'
import shadowMapping from '../../../examples/08-raytracing/shadow-mapping.ts?raw'
import { runExample as runShadowMapping } from '../../../examples/08-raytracing/shadow-mapping.ts'
import rayCasting from '../../../examples/08-raytracing/ray-casting.ts?raw'
import { runExample as runRayCasting } from '../../../examples/08-raytracing/ray-casting.ts'
import raySphere from '../../../examples/08-raytracing/ray-sphere.ts?raw'
import { runExample as runRaySphere } from '../../../examples/08-raytracing/ray-sphere.ts'
import rayTriangle from '../../../examples/08-raytracing/ray-triangle.ts?raw'
import { runExample as runRayTriangle } from '../../../examples/08-raytracing/ray-triangle.ts'
import bvhExample from '../../../examples/08-raytracing/bvh.ts?raw'
import { runExample as runBvh } from '../../../examples/08-raytracing/bvh.ts'
import reflectionRefraction from '../../../examples/08-raytracing/reflection-refraction.ts?raw'
import { runExample as runReflectionRefraction } from '../../../examples/08-raytracing/reflection-refraction.ts'
import recursiveTracing from '../../../examples/08-raytracing/recursive-tracing.ts?raw'
import { runExample as runRecursiveTracing } from '../../../examples/08-raytracing/recursive-tracing.ts'

import processDemo from '../../../examples/08-raytracing/process-visualizer.ts?raw'
import { runExample as runprocessDemo } from '../../../examples/08-raytracing/process-visualizer.ts'
import reflectionDemo from '../../../examples/08-raytracing/reflection.ts?raw'
import { runExample as runreflectionDemo } from '../../../examples/08-raytracing/reflection.ts'
import giDemo from '../../../examples/08-raytracing/global-illumination.ts?raw'
import { runExample as rungiDemo } from '../../../examples/08-raytracing/global-illumination.ts'
import processCore from '../../../packages/cg-algorithms/src/raytracing-process.ts?raw'
import giCore from '../../../packages/cg-algorithms/src/raytracing-gi.ts?raw'

import crossDemo from '../../../examples/08-raytracing/triangle-cross-product.ts?raw'
import { runExample as runCrossDemo } from '../../../examples/08-raytracing/triangle-cross-product.ts'
import mtDemo from '../../../examples/08-raytracing/moller-trumbore.ts?raw'
import { runExample as runMtDemo } from '../../../examples/08-raytracing/moller-trumbore.ts'

import constructionCore from '../../../packages/cg-algorithms/src/raytracing-bvh-construction.ts?raw'
import constructionExample from '../../../examples/08-raytracing/bvh-construction.ts?raw'
import { runExample as runConstruction } from '../../../examples/08-raytracing/bvh-construction.ts'

import slabExample from '../../../examples/08-raytracing/slab.ts?raw'
import { runExample as runSlab } from '../../../examples/08-raytracing/slab.ts'

type CodeEntry = Pick<Topic, 'example' | 'run' | 'coreName' | 'core' | 'think'>

const shadowCore = { coreName: 'raytracing-shadows.ts', core: shadows }
const intersectionCore = {
  coreName: 'raytracing-intersections.ts / visibility-rays.ts',
  core: `${intersections}\n\n${rays}`,
}
const codeById: Record<RaytracingDemoId, CodeEntry> = {
  slab: {example:slabExample,run:runSlab,coreName:'raytracing-bvh.ts',core:bvh,think:'方向成分が0のとき、この軸は全体の交差判定にどう影響するでしょうか。'},
  'bvh-construction': {example:constructionExample,run:runConstruction,coreName:'raytracing-bvh-construction.ts / raytracing-bvh.ts',core:`${constructionCore}\n${bvh}`,think:'左右の箱が重なっていても、物体集合は正しく分かれているでしょうか。'},
  'triangle-cross-product': {...intersectionCore,example:crossDemo,run:runCrossDemo,think:'頂点順を反転すると、外積と法線はそれぞれどう変化するでしょうか。'},
  'moller-trumbore': {...intersectionCore,example:mtDemo,run:runMtDemo,think:'detが負の場合と、ほぼ0の場合では、意味がどのように異なるでしょうか。'},
  reflection: {example:reflectionDemo,run:runreflectionDemo,coreName:'raytracing-optics.ts',core:optics,think:'平面の傾きを2倍にすると反射方向はどう変わるでしょうか。'},
  'process-visualizer': {example:processDemo,run:runprocessDemo,coreName:'raytracing-process.ts / optics / rays',core:`${processCore}\n${optics}\n${rays}`,think:'再帰から戻った色に、親の反射率はどの時点で掛けられるでしょうか。'},
  'global-illumination': {example:giDemo,run:rungiDemo,coreName:'raytracing-gi.ts / raytracing-process.ts',core:`${giCore}\n${processCore}`,think:'拡散方向のサンプル数が増えると、平均とばらつきはどう変わるでしょうか。'},
  'point-area-light': {
    ...shadowCore, example: pointAreaLight, run: runPointAreaLight,
    think: '同じ幅の面光源を遮蔽物から遠ざけると、半影の幅はどうなるでしょうか。',
  },
  'umbra-penumbra': {
    ...shadowCore, example: umbraPenumbra, run: runUmbraPenumbra,
    think: '受光点を本影から完全照明の領域へ動かすと、発光面のどこから見え始めるでしょうか。',
  },
  'shadow-ray': {
    example: shadowRay, run: runShadowRay,
    coreName: 'raytracing-shadows.ts / visibility-rays.ts', core: `${shadows}\n\n${rays}`,
    think: '同じレイ上で遮蔽物を光源の後ろまで動かすと、どの条件で判定が変わるでしょうか。',
  },
  'shadow-mapping': {
    ...shadowCore, example: shadowMapping, run: runShadowMapping,
    think: 'バイアスを大きくすると、接地部分の影はどう変わるでしょうか。',
  },
  'ray-casting': {
    ...intersectionCore, example: rayCasting, run: runRayCasting,
    think: '2つの物体に当たるレイでは、画素にどちらの物体が表示されるでしょうか。',
  },
  'ray-sphere': {
    ...intersectionCore, example: raySphere, run: runRaySphere,
    think: 'レイの始点が球の内側にあるとき、2つの根の符号はどうなるでしょうか。',
  },
  'ray-triangle': {
    example: rayTriangle, run: runRayTriangle,
    coreName: `${intersectionCore.coreName} / visibility-raster.ts`, core: `${intersectionCore.core}\n\n${raster}`,
    think: '交点が辺の上にあるとき、どの頂点に対応する重心座標が0になるでしょうか。',
  },
  bvh: {
    example: bvhExample, run: runBvh,
    coreName: 'raytracing-bvh.ts / visibility-rays.ts', core: `${bvh}\n\n${rays}`,
    think: '親の箱とレイが交差しないとき、子の箱を調べる必要はあるでしょうか。',
  },
  'reflection-refraction': {
    example: reflectionRefraction, run: runReflectionRefraction,
    coreName: 'raytracing-optics.ts / shading-advanced.ts / visibility-rays.ts', core: `${optics}\n\n${advancedShading}\n\n${rays}`,
    think: 'ガラス側と空気側を入れ替えると、全反射が起こり得る入射方向はどう変わるでしょうか。',
  },
  'recursive-tracing': {
    example: recursiveTracing, run: runRecursiveTracing,
    coreName: 'raytracing-process.ts / raytracing-optics.ts / raytracing-shadows.ts / visibility-rays.ts',
    core: `${processCore}\n\n${optics}\n\n${shadows}\n\n${rays}`,
    think: '屈折したレイがガラスから出射するまでに、何回の二次レイ生成が必要でしょうか。',
  },
}

export const session08: CourseSession = {
  id: '08',
  number: 8,
  date: '2026年12月4日',
  title: 'レンダリングその3：影とレイトレーシング',
  description: '光源への可視性、レイと物体の交差、反射と屈折を17の実験で確かめます。',
  topics: raytracingDemos.map(demo => ({
    ...codeById[demo.id],
    id: demo.id,
    number: demo.number,
    part: demo.part,
    minutes: demo.minutes,
    title: demo.title,
    priority: demo.priority,
    studyMode: demo.studyMode,
    slideReference: demo.slideReference,
    question: demo.question,
    purpose: demo.purpose,
    operation: demo.operation,
    observe: demo.observe,
    explanation: demo.explanation,
    demo: demo.component,
    demoProps: { topic: demo.id },
  })),
  stories: [
    {
      title: '光源が見えるか調べる',
      description: '点光源と面光源の影を比べ、可視率と深度比較で影が決まる手順を追います。',
      topicIds: ['point-area-light', 'umbra-penumbra', 'shadow-ray', 'shadow-mapping'],
    },
    {
      title: 'レイが最初に当たる場所を求める',
      description: '一次レイの交点を求め、箱で候補を絞ると判定回数がどう変わるか確かめます。',
      topicIds: ['ray-casting', 'ray-sphere', 'ray-triangle', 'triangle-cross-product', 'moller-trumbore', 'slab', 'bvh-construction', 'bvh'],
    },
    {
      title: '反射・屈折したレイを追う',
      description: '境界で変わる進行方向と、再帰深さによる像の変化を対応づけます。',
      topicIds: ['reflection', 'reflection-refraction', 'recursive-tracing', 'process-visualizer', 'global-illumination'],
    },
  ],
}
