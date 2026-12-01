import { partitionBvhSpheres, sphereBounds, type Bounds, type BvhAxisPolicy, type NamedSphere } from './raytracing-bvh.ts'

export type ConstructionAxisPolicy = Exclude<BvhAxisPolicy, 'bounds'>
export type ConstructionStage = 'bounds' | 'axis' | 'median' | 'partition' | 'leaf' | 'complete'
export interface ConstructionNode {
  name: string
  depth: number
  parent: string | null
  bounds: Bounds
  objects: NamedSphere[]
  children: ConstructionNode[]
  split?: ReturnType<typeof partitionBvhSpheres>
}
export interface ConstructionEvent { stage: ConstructionStage; node: string }
export interface BvhConstruction {
  root: ConstructionNode
  nodes: ConstructionNode[]
  events: ConstructionEvent[]
  leafSize: number
  axisPolicy: ConstructionAxisPolicy
}

/** 実際のCPU構築処理を記録する。探索教材と同じ分割関数を使う。
 * 空間を8セルに切るoctreeと異なり、物体集合を左右に分けて包み直す。
 */
export function buildBvhConstruction(spheres: NamedSphere[], options: { leafSize?: number; axisPolicy?: ConstructionAxisPolicy } = {}): BvhConstruction {
  const leafSize = options.leafSize ?? 1
  const axisPolicy = options.axisPolicy ?? 'auto'
  if (!Number.isInteger(leafSize) || leafSize < 1) throw new RangeError('葉の上限は1以上の整数です')
  if (!spheres.length) throw new RangeError('BVHには球が1個以上必要です')
  const events: ConstructionEvent[] = []
  const nodes: ConstructionNode[] = []
  function build(objects: NamedSphere[], name: string, parent: string | null, depth: number): ConstructionNode {
    const node: ConstructionNode = { name, parent, depth, bounds:sphereBounds(objects), objects, children:[] }
    nodes.push(node)
    events.push({ stage:'bounds', node:name })
    if (objects.length <= leafSize) {
      events.push({ stage:'leaf', node:name })
      return node
    }
    node.split = partitionBvhSpheres(objects, axisPolicy)
    events.push({ stage:'axis', node:name }, { stage:'median', node:name }, { stage:'partition', node:name })
    node.children = [build(node.split.left, name+'L', name, depth+1), build(node.split.right, name+'R', name, depth+1)]
    events.push({ stage:'complete', node:name })
    return node
  }
  // 呼び出し元の位置編集が、記録済みの構築結果へ混入しないようにコピーする。
  const objects = spheres.map(s => ({ ...s, center:[...s.center] as NamedSphere['center'] }))
  const root = build(objects, '1', null, 0)
  return { root, nodes, events, leafSize, axisPolicy }
}

/** イベントの先頭から再生する純粋関数。戻る・リセットでも同じ状態を復元。 */
export function constructionFrame(construction: BvhConstruction, requestedCursor: number) {
  const cursor = Number.isNaN(requestedCursor) ? 0 : Math.max(0, Math.min(construction.events.length, Math.floor(requestedCursor)))
  const shown = construction.events.slice(0, cursor)
  const visible = new Set<string>()
  const completed = new Set<string>()
  for (const event of shown) {
    visible.add(event.node)
    if (event.stage === 'partition') {
      const node = construction.nodes.find(item => item.name === event.node)!
      for (const child of node.children) visible.add(child.name)
    }
    if (event.stage === 'leaf' || event.stage === 'complete') completed.add(event.node)
  }
  return { cursor, current:shown.at(-1) ?? null, nodes:construction.nodes.filter(node => visible.has(node.name)), completed:[...completed] }
}
