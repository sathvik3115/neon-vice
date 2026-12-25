// What a player has reached in jobs, races and collectibles. One save section, `jobs`; the save system decides when to write.
export class Progress {
  static of(game) { return game.progress ||= new Progress(game) }
  constructor(game) {
    this.clear()
    game.save.register('jobs', { get: () => this.get(), set: (d) => this.set(d) })
  }
  clear() { this.levels = {}; this.earned = {}; this.best = {}; this.wins = {}; this.packages = new Set(); this.jumps = new Set(); this.imports = { list: 0, done: [] }; this.rev = (this.rev || 0) + 1 }
  get() { return { levels: { ...this.levels }, earned: { ...this.earned }, best: { ...this.best }, wins: { ...this.wins }, packages: [...this.packages], jumps: [...this.jumps], imports: { list: this.imports.list, done: [...this.imports.done] } } }
  set(d) {
    this.clear()
    if (!d) return
    const nums = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => Number.isFinite(v)))
    this.levels = nums(d.levels); this.earned = nums(d.earned); this.best = nums(d.best); this.wins = nums(d.wins)
    this.packages = new Set(d.packages || []); this.jumps = new Set(d.jumps || [])
    if (d.imports) this.imports = { list: d.imports.list | 0, done: [...(d.imports.done || [])] }
  }
}
