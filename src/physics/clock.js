// One clock for everything that has weight: fixed steps of 1/60 s, at most four in a frame, and a share of the next step
// (`alpha`) for drawing between the last two states. Speed of play may be changed (slow motion); the step never is.
export const STEP = 1 / 60, MAX_STEPS = 4, GRAVITY = 9.81

export class Clock {
  constructor() { this.left = 0; this.alpha = 1; this.steps = 0; this.scale = 1; this.time = 0; this.list = [] }

  // part: { order, before?(dt), step(h), after?(alpha, dt) }. before and after run once a frame, step once per step.
  // Lower order goes first. Returns the function that takes it off again.
  add(part) { this.list.push(part); this.list.sort((a, b) => (a.order || 0) - (b.order || 0)); return () => { this.list = this.list.filter(p => p !== part) } }

  update(dt) {
    if (!(dt > 0)) dt = 0
    dt *= this.scale
    const l = this.list
    let n = 0
    this.left += dt
    // a hair of tolerance keeps a steady 60 Hz screen at one step a frame
    while (this.left >= STEP - 1e-5 && n < MAX_STEPS) { this.left -= STEP; n++ }
    if (this.left < 0) this.left = 0
    if (this.left >= STEP) this.left %= STEP          // too slow a machine: time is lost, never piled up
    this.steps = n; this.alpha = this.left / STEP
    for (let i = 0; i < l.length; i++) l[i].before?.(dt)
    for (let k = 0; k < n; k++) { this.time += STEP; for (let i = 0; i < l.length; i++) l[i].step?.(STEP) }
    for (let i = 0; i < l.length; i++) l[i].after?.(this.alpha, dt)
    return n
  }

  reset() { this.left = 0; this.alpha = 1; this.steps = 0 }
}
