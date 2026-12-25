// Life at the edge of the city: gulls and pigeons, boats and a ship, airliners. Nothing here can be touched, and
// none of it is sent over the network: boats and planes follow the game clock, birds belong to each player's screen.
import { Birds } from './ambientlife/birds.js'
import { Boats } from './ambientlife/boats.js'
import { Plane } from './ambientlife/plane.js'
import { FAR } from './ambientlife/shared.js'

export default class AmbientLife {
  static id = 'ambientlife'
  static order = 70

  constructor(game) { this.game = game; game.ambientlife = this; this.parts = [] }

  start() {
    this.stop()
    const g = this.game
    this.birds = new Birds(g)
    this.boats = new Boats(g)
    this.plane = new Plane(g)
    this.parts = [this.birds, this.boats, this.plane]
  }

  stop() {
    for (const p of this.parts) p.dispose()
    this.parts = []
  }

  update(dt) {
    const { sky } = this.game, w = sky.wx
    FAR.uHaze.value = 1700 * w.vis * w.vis * (1 - 0.45 * w.mist)
    FAR.uLit.value = sky.lights
    FAR.uBlink.value = (sky.time * 0.9) % 1 < 0.09 ? 1 : 0
    FAR.uAir.value.copy(sky.horizon)
    for (const p of this.parts) p.update(dt)
  }
}
