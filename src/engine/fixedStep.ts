export class FixedStep {
  private accumulator = 0;
  readonly dt = 1 / 120;
  dropped = 0;
  advance(delta: number, simulate: (dt: number) => void) {
    const accepted = Math.max(0, Math.min(delta, 0.25));
    this.dropped += Math.max(0, delta - accepted);
    this.accumulator += accepted;
    while (this.accumulator + 1e-10 >= this.dt) {
      simulate(this.dt);
      this.accumulator -= this.dt;
    }
    return Math.max(0, this.accumulator / this.dt);
  }
  reset() {
    this.accumulator = 0;
  }
}
