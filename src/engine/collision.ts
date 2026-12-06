/** Separating-axis test for oriented vehicle footprints, in metres. */
export function overlaps(
  ax: number,
  az: number,
  ah: number,
  aw: number,
  al: number,
  bx: number,
  bz: number,
  bh: number,
  bw: number,
  bl: number,
) {
  if (Math.hypot(ax - bx, az - bz) > (al + bl + aw + bw) / 2) return false;
  const aa = [Math.cos(ah), -Math.sin(ah)],
    af = [Math.sin(ah), Math.cos(ah)],
    ba = [Math.cos(bh), -Math.sin(bh)],
    bf = [Math.sin(bh), Math.cos(bh)];
  for (const n of [aa, af, ba, bf]) {
    const center = Math.abs((bx - ax) * n[0] + (bz - az) * n[1]);
    const ra =
      (aw / 2) * Math.abs(aa[0] * n[0] + aa[1] * n[1]) +
      (al / 2) * Math.abs(af[0] * n[0] + af[1] * n[1]);
    const rb =
      (bw / 2) * Math.abs(ba[0] * n[0] + ba[1] * n[1]) +
      (bl / 2) * Math.abs(bf[0] * n[0] + bf[1] * n[1]);
    if (center >= ra + rb) return false;
  }
  return true;
}
