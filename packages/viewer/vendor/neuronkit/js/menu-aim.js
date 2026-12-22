// Is the new point inside the hull of the previous point and the four
// corners of the destination? Equivalently, does the ray through the
// new point still hit the rectangle at or beyond that point?
export function headsTo(from, to, { left, right, top, bottom }) {
  if (!from || (from.x === to.x && from.y === to.y)) return false;
  let enter = 1, exit = Infinity;
  for (const [pos, delta, low, high] of [
    [from.x, to.x - from.x, left, right],
    [from.y, to.y - from.y, top, bottom],
  ]) {
    if (!delta) {
      if (pos < low || pos > high) return false;
      continue;
    }
    const a = (low - pos) / delta, b = (high - pos) / delta;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
  }
  return enter <= exit;
}
