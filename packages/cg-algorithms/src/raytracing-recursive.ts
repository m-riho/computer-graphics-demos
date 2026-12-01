import type { Vec3 } from './matrix4.ts'
import { difference, dot, nearestPositiveHit, pointOnRay, primaryRay, sphereIntersections, unit, type Ray } from './visibility-rays.ts'
import { reflect } from './raytracing-optics.ts'
import { shadowSegment } from './raytracing-shadows.ts'

const spheres = [
  {id:'銀',center:[-.85,.92,-.55] as Vec3,radius:.92,color:[.74,.83,.9] as Vec3,mirror:.82},
  {id:'朱',center:[.95,.72,.05] as Vec3,radius:.72,color:[.93,.2,.09] as Vec3,mirror:.42},
  {id:'金',center:[.84,.45,-1.9] as Vec3,radius:.45,color:[.96,.61,.12] as Vec3,mirror:.24},
]
const camera: Vec3 = [0,1.55,4.8]
const light: Vec3 = [-3,5,3]
const epsilon = 1e-4

/** 鏡球と格子床。各画素で最短交点・局所照明・鏡面二次レイを計算する。 */
export function renderMirrors(width: number, height: number, maxDepth: number) {
  const pixels = new Uint8ClampedArray(width*height*4)
  let rays = 0
  function trace(ray: Ray, remaining: number): Vec3 {
    rays++
    const hits = spheres.flatMap(sphere => sphereIntersections(ray,sphere).roots.map(t=>({id:sphere.id,t})))
    if (ray.direction[1] < 0) hits.push({id:'床',t:-ray.origin[1]/ray.direction[1]})
    const nearest = nearestPositiveHit(hits)
    if (!nearest) {
      const sky = Math.max(0,ray.direction[1])
      return [.36+.18*sky,.53+.16*sky,.73+.16*sky]
    }

    const point = pointOnRay(ray,nearest.t)
    const sphere = spheres.find(item=>item.id===nearest.id)
    const normal: Vec3 = sphere ? unit(difference(point,sphere.center)) : [0,1,0]
    const checker = (Math.floor(point[0])+Math.floor(point[2])) % 2 === 0
    const base: Vec3 = sphere?.color ?? (checker ? [.66,.73,.78] : [.10,.17,.24])
    const mirror = sphere?.mirror ?? .24
    const offset: Vec3 = [point[0]+epsilon*normal[0],point[1]+epsilon*normal[1],point[2]+epsilon*normal[2]]
    const shadowRay = primaryRay(offset,light)
    const shadowed = spheres.some(object => shadowSegment(offset,light,object).blocked)
    const diffuse = shadowed ? 0 : Math.max(0,dot(normal,shadowRay.direction))
    const local = (1-mirror)*(.12+.88*diffuse)
    const color: Vec3 = [base[0]*local,base[1]*local,base[2]*local]
    if (remaining>0) {
      const reflected = trace({origin:offset,direction:reflect(ray.direction,normal)},remaining-1)
      for (let channel=0;channel<3;channel++) color[channel] += mirror*reflected[channel]
    }
    return color
  }
  for (let y=0;y<height;y++) {
    for (let x=0;x<width;x++) {
      const u = (2*(x+.5)/width-1)*width/height*.39
      const v = (1-2*(y+.5)/height)*.39
      const ray = {origin:camera,direction:unit([u,v-.16,-1])}
      const linear = trace(ray,maxDepth)
      const index = 4*(y*width+x)
      for (let c=0;c<3;c++) pixels[index+c] = 255*Math.min(1,Math.max(0,linear[c]))**(1/2.2)
      pixels[index+3] = 255
    }
  }
  return {width,height,pixels,rays}
}
