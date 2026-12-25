// Bare viewer for one interior: /tools/preview/interiors.html?type=diner. __show(type, [x, y, z], [tx, ty, tz], { day, a, b })
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { Cell, loadKit, loadType } from '/src/systems/interiors/cell.js'
const r = new THREE.WebGLRenderer({ antialias: true }); r.setSize(innerWidth, innerHeight); r.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(r.domElement)
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.05, 200), comp = new EffectComposer(r, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }))
comp.addPass(new RenderPass(scene, cam)); comp.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.32, 0.55, 0.92)); comp.addPass(new OutputPass())
const cells = {}
window.__show = async (type, from, to, { day = 1, a = 1, b = 1, fov = 62, open = 0 } = {}) => {
  const kit = await loadKit(); const c = cells[type] ||= new Cell(await loadType(type), kit)
  scene.clear(); scene.add(c.group); c.shade.visible = false
  const g = c.head.groups; c.u.uDay.value.set(1, 0.98, 0.94).multiplyScalar(day); c.u.uNight.value = 1 - day; c.u.uA.value.set(...(g.a || [1, 1, 1])).multiplyScalar(a); c.u.uB.value.set(...(g.b || [1, 1, 1])).multiplyScalar(b)
  c.head.parts.forEach((p, i) => c.setPart(i + 1, open))
  cam.position.set(...from); cam.lookAt(...to); cam.fov = fov; cam.updateProjectionMatrix(); c.frame(cam.position, 1); comp.render(); comp.render()
  return { tris: r.info.render.triangles }
}
window.__ready = true
