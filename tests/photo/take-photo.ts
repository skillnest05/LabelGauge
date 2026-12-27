import type { Point } from '../../src/core/photo/scale';
import type { ArtworkPage } from '../../src/pdf/artwork';

/** How much of the photo the label fills. */
const SHARE = 0.86;

export interface Shot {
  /** How far each corner of the label moves inwards or outwards, as a share of the photo. */
  corners: [x: number, y: number][];
  /** Darkness of the shadow in the far corner, from 0 to 1. */
  shadow: number;
  /** Strength of the camera noise, in steps of brightness. */
  noise: number;
  blurPx: number;
  /** Quarter turns to the right. */
  turns?: number;
  size?: [width: number, height: number];
}

/** Four ordinary ways to hold a phone, none of them straight. */
export const SHOTS: Shot[] = [
  {
    corners: [
      [0.02, 0.01],
      [-0.01, 0.02],
      [0.01, -0.02],
      [-0.02, 0],
    ],
    shadow: 0.4,
    noise: 26,
    blurPx: 1.2,
  },
  {
    corners: [
      [-0.01, 0],
      [0.02, 0.03],
      [-0.02, 0.01],
      [0, -0.02],
    ],
    shadow: 0.3,
    noise: 34,
    blurPx: 1.8,
  },
  {
    corners: [
      [0.03, 0.02],
      [0, -0.01],
      [0, 0.02],
      [0.01, -0.01],
    ],
    shadow: 0.5,
    noise: 20,
    blurPx: 2.2,
  },
  {
    corners: [
      [0, 0.03],
      [-0.02, 0],
      [0.02, 0],
      [-0.01, 0.02],
    ],
    shadow: 0.2,
    noise: 30,
    blurPx: 1.5,
  },
];

/** Where the corners of the label are on the photo, clockwise from the top left, in dots. */
export function cornersIn(page: ArtworkPage, shot: Shot): [Point, Point, Point, Point] {
  const [width, height] = shot.size ?? [2400, 3000];
  const scale = Math.min((width * SHARE) / page.widthMm, (height * SHARE) / page.heightMm);
  const [w, h] = [Math.round(page.widthMm * scale), Math.round(page.heightMm * scale)];
  const [left, top] = [(width - w) / 2, (height - h) / 2];
  const straight: Point[] = [
    [left, top],
    [left + w, top],
    [left + w, top + h],
    [left, top + h],
  ];
  return straight.map(([x, y], i): Point => {
    const [dx, dy] = shot.corners[i] ?? [0, 0];
    return [x + dx * width, y + dy * height];
  }) as [Point, Point, Point, Point];
}

/** Draws a page of artwork as if someone had taken a photo of it on a table. */
export async function takePhoto(page: ArtworkPage, shot: Shot): Promise<Blob> {
  const [width, height] = shot.size ?? [2400, 3000];
  const scale = Math.min((width * SHARE) / page.widthMm, (height * SHARE) / page.heightMm);
  const label = await page.draw([0, 0, page.widthMm, page.heightMm], scale);
  const source = pixelsOf(label);

  const left = (width - label.width) / 2;
  const top = (height - label.height) / 2;
  const corners = [
    [left, top],
    [left + label.width, top],
    [left + label.width, top + label.height],
    [left, top + label.height],
  ].map(([x = 0, y = 0], i) => {
    const [dx, dy] = shot.corners[i] as [number, number];
    return [x + dx * width, y + dy * height] as [number, number];
  });
  const toLabel = inverseOf(squareTo(corners));

  const photo = new ImageData(width, height);
  let seed = 7;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [a, b, c, d, e, f, g, h, k] = toLabel as [
        number,
        number,
        number,
        number,
        number,
        number,
        number,
        number,
        number,
      ];
      const w = g * x + h * y + k;
      const u = ((a * x + b * y + c) / w) * label.width;
      const v = ((d * x + e * y + f) / w) * label.height;
      seed = (seed * 16807) % 2147483647;
      const noise = (seed / 2147483647 - 0.5) * shot.noise;
      const light = 1 - shot.shadow * ((x / width + y / height) / 2);
      const isTable = u < 0 || v < 0 || u >= label.width - 1 || v >= label.height - 1;
      const stripe = (x * 0.14 + y) % 90 < 40 ? 0 : 14;
      for (let channel = 0; channel < 3; channel++) {
        const colour = isTable
          ? ([138, 106, 74][channel] as number) - stripe
          : mix(source, u, v, channel);
        photo.data[(y * width + x) * 4 + channel] = colour * light + noise;
      }
      photo.data[(y * width + x) * 4 + 3] = 255;
    }
  }

  const sharp = canvasOf(width, height);
  sharp.context.putImageData(photo, 0, 0);
  const turns = shot.turns ?? 0;
  const out = turns % 2 === 0 ? canvasOf(width, height) : canvasOf(height, width);
  out.context.filter = `blur(${shot.blurPx}px)`;
  out.context.translate(out.canvas.width / 2, out.canvas.height / 2);
  out.context.rotate((turns * Math.PI) / 2);
  out.context.drawImage(sharp.canvas, -width / 2, -height / 2);
  return new Promise((resolve, reject) => {
    const done = (blob: Blob | null) => (blob ? resolve(blob) : reject(new Error('No photo')));
    out.canvas.toBlob(done, 'image/jpeg', 0.82);
  });
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  return { canvas, context: canvas.getContext('2d') as CanvasRenderingContext2D };
}

const pixelsOf = (canvas: HTMLCanvasElement) =>
  (canvas.getContext('2d') as CanvasRenderingContext2D).getImageData(
    0,
    0,
    canvas.width,
    canvas.height,
  );

/** The colour between four dots. */
function mix({ data, width }: ImageData, u: number, v: number, channel: number): number {
  const [x, y] = [Math.floor(u), Math.floor(v)];
  const at = (dx: number, dy: number) => data[((y + dy) * width + x + dx) * 4 + channel] as number;
  const [across, down] = [u - x, v - y];
  const above = at(0, 0) * (1 - across) + at(1, 0) * across;
  const under = at(0, 1) * (1 - across) + at(1, 1) * across;
  return above * (1 - down) + under * down;
}

/** The perspective that takes a square of size 1 to four corners, clockwise from the top left. */
function squareTo(corners: [number, number][]): number[] {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners as [
    [number, number],
    [number, number],
    [number, number],
    [number, number],
  ];
  const [dx1, dx2, dx3] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3];
  const [dy1, dy2, dy3] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3];
  const base = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / base;
  const h = (dx1 * dy3 - dx3 * dy1) / base;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}

function inverseOf(m: number[]): number[] {
  const [a, b, c, d, e, f, g, h, k] = m as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  return [
    e * k - f * h,
    c * h - b * k,
    b * f - c * e,
    f * g - d * k,
    a * k - c * g,
    c * d - a * f,
    d * h - e * g,
    b * g - a * h,
    a * e - b * d,
  ];
}
