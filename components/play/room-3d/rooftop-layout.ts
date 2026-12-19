export const TOWER = 3;
export const CITY_PITCH = .302;

/** Shared coordinates for the HTML controls and the WebGL signs, in skyline units. */
export function rooftopLayout(mobile: boolean, px: number, py: number) {
  const aspect = px / py;
  const W = mobile ? Math.max(540, 740 * aspect) : Math.max(1000, 636 * aspect);
  const H = W / aspect;
  const points: [x: number, y: number, width: number][] = mobile
    ? [[W * .20, 118, 173], [W * .23, H - 133, 204], [W * .79, H - 99, 187]]
    : [[W * .126, 191, 189], [W * .185, H - 135, 218], [W * .874, H * .648, 189]];
  const x = W * (mobile ? .79 : .877), roof = mobile ? 171 : 166;
  const tip = roof - 153.5 * Math.cos(CITY_PITCH);
  const unit = W / px;
  const mast = { x, roof, tip, radius: Math.max(23 * unit, 20), bottom: Math.max(46 * unit, roof - 82) };
  return { W, H, points, mast };
}

/** Only reached after the room ray misses. Include the beacon above the sign. */
export function rooftopAt(x: number, y: number, width: number, height: number) {
  const { W, H, points, mast } = rooftopLayout(width / height < 1.12, width, height);
  if (Math.abs(x * W - mast.x) <= mast.radius && y * H <= mast.bottom) return TOWER;
  const hit = points.findIndex(([px, py, w]) =>
    Math.abs(x * W - px) <= w * .55 && Math.abs(y * H - py) <= w * .405,
  );
  return hit < 0 ? null : hit;
}
