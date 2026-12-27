/** Below this difference between dark and light there is only noise, which must not be blown up. */
const LEAST_RANGE = 16;

/**
 * Stretches the contrast of each part of a picture on its own, in place, so that a faint stamp on a
 * dark or coloured field stands out. `data` holds red, green, blue and alpha for each dot.
 */
export function stretchContrast(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cell: number,
): void {
  const [across, down] = [Math.ceil(width / cell), Math.ceil(height / cell)];
  const lows = new Float32Array(across * down);
  const highs = new Float32Array(across * down);
  const lightOf = (at: number) =>
    ((data[at] as number) * 77 + (data[at + 1] as number) * 150 + (data[at + 2] as number) * 29) >>
    8;
  for (let row = 0; row < down; row++) {
    for (let column = 0; column < across; column++) {
      const counts = new Uint32Array(256);
      let dots = 0;
      for (let y = row * cell; y < Math.min(height, (row + 1) * cell); y++) {
        for (let x = column * cell; x < Math.min(width, (column + 1) * cell); x++) {
          const light = lightOf((y * width + x) * 4);
          counts[light] = (counts[light] as number) + 1;
          dots++;
        }
      }
      // A few dots of glare or dirt must not decide.
      const skip = dots * 0.01;
      let [low, high, seen] = [0, 255, 0];
      while (low < 255 && (seen += counts[low] as number) <= skip) low++;
      seen = 0;
      while (high > 0 && (seen += counts[high] as number) <= skip) high--;
      const missing = Math.max(0, LEAST_RANGE - (high - low)) / 2;
      lows[row * across + column] = low - missing;
      highs[row * across + column] = high + missing;
    }
  }

  /** The value between the middles of the four nearest parts, so that no edges appear. */
  const between = (values: Float32Array, x: number, y: number) => {
    const column = Math.min(across - 1, Math.max(0, x / cell - 0.5));
    const row = Math.min(down - 1, Math.max(0, y / cell - 0.5));
    const [left, top] = [Math.floor(column), Math.floor(row)];
    const [right, foot] = [Math.min(across - 1, left + 1), Math.min(down - 1, top + 1)];
    const at = (r: number, c: number) => values[r * across + c] as number;
    const upper = at(top, left) + (at(top, right) - at(top, left)) * (column - left);
    const lower = at(foot, left) + (at(foot, right) - at(foot, left)) * (column - left);
    return upper + (lower - upper) * (row - top);
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      const low = between(lows, x, y);
      const light = ((lightOf(at) - low) * 255) / (between(highs, x, y) - low);
      data[at] = data[at + 1] = data[at + 2] = light;
    }
  }
}
