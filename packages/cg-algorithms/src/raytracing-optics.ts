import type { Vec3 } from './matrix4.ts'
import { dot } from './visibility-rays.ts'
import { fresnelDielectric } from './shading-advanced.ts'

/** D は面に向かう進行方向。N は単位法線。 */
export function reflect(direction: Vec3, normal: Vec3): Vec3 {
  const projection = 2 * dot(direction, normal)
  return [direction[0] - projection * normal[0], direction[1] - projection * normal[1], direction[2] - projection * normal[2]]
}

/** 上の媒質から下の媒質へ進む。角度は法線から測る（度）。 */
export function interfaceDirections(angle: number, fromIOR: number, toIOR: number) {
  const radians = angle * Math.PI / 180
  const incident: Vec3 = [Math.sin(radians), -Math.cos(radians), 0]
  const reflected = reflect(incident, [0,1,0])
  const optics = fresnelDielectric(angle, fromIOR, toIOR)
  // 臨界角では法線方向の透過エネルギーは0だが、幾何学的な極限方向は界面に沿う。
  const sinTransmitted = fromIOR * incident[0] / toIOR
  if (fromIOR > toIOR && Math.abs(sinTransmitted - 1) < 4 * Number.EPSILON) {
    return { ...optics, incident, reflected, refracted:[1,0,0] as Vec3,
      reflectance:1, transmittedAngle:90, totalInternalReflection:false }
  }
  let refracted: Vec3 | null = null
  if (optics.transmittedAngle !== null) {
    const theta = optics.transmittedAngle * Math.PI / 180
    refracted = [Math.sin(theta), -Math.cos(theta), 0]
  }
  return { incident, reflected, refracted, ...optics }
}

/** 単位D,Nを法線成分と接線成分に分け、反射後と対比する。 */
export function reflectionComponents(direction: Vec3, normal: Vec3) {
  const projection = dot(direction, normal)
  const normalPart = normal.map(value => projection * value) as Vec3
  const tangent = direction.map((value, index) => value - normalPart[index]) as Vec3
  return { normal: normalPart, tangent, reflected: reflect(direction, normal) }
}

/** Schlick単独は全反射を判定しない。その差を厳密Fresnelと比較する教材用値。 */
export function compareFresnel(angle: number, fromIOR: number, toIOR: number) {
  const exact = interfaceDirections(angle, fromIOR, toIOR)
  const r0 = ((fromIOR - toIOR) / (fromIOR + toIOR)) ** 2
  const schlick = fromIOR === toIOR ? 0 : r0 + (1-r0)*(1-Math.cos(angle*Math.PI/180))**5
  return { schlick, physical: exact.reflectance, totalInternalReflection: exact.totalInternalReflection }
}
