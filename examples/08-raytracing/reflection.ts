import { reflectionComponents } from '../../packages/cg-algorithms/src/raytracing-optics.ts'
// Dは面へ向かう単位方向。法線成分だけが反転する。
export function runExample() {
  return reflectionComponents([0.6,-0.8,0], [0,1,0])
}
