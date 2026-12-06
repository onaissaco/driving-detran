/** Continuous centreline with seven-metre turn radii instead of corner teleportation. */
export function trafficPose(distance: number) {
  const half = 57.8,
    radius = 7,
    straight = 2 * (half - radius),
    segment = straight + (Math.PI * radius) / 2;
  const d = ((distance % (4 * segment)) + 4 * segment) % (4 * segment),
    quadrant = Math.floor(d / segment),
    along = d % segment;
  let x: number, z: number, heading: number;
  if (along < straight) {
    x = half - radius - along;
    z = -half;
    heading = Math.PI / 2;
  } else {
    const turn = (along - straight) / radius;
    x = -half + radius - Math.sin(turn) * radius;
    z = -half + radius - Math.cos(turn) * radius;
    heading = Math.PI / 2 + turn;
  }
  const angle = (quadrant * Math.PI) / 2,
    cos = Math.cos(angle),
    sin = Math.sin(angle);
  return {
    x: x * cos + z * sin,
    z: -x * sin + z * cos,
    heading: heading + angle,
  };
}
