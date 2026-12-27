import type { InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import {
  alongSideways,
  findBoxes,
  isCovered,
  madeLevel,
  mayBeSideways,
  type Sideways,
  type TextBox,
} from '../core/photo/boxes';
import type { ReadLine } from '../core/photo/lines';
import { stretchContrast } from '../core/photo/local-contrast';
import {
  averageChance,
  lettersIn,
  toReadLine,
  type Letters,
  type ReadLetter,
} from '../core/photo/words';

type Engine = typeof import('onnxruntime-web/wasm');

/** How a photo has to be turned before its lines are level. */
export interface Position {
  /** Quarter turns to the right. */
  turns: number;
  /** What is left after that, in radians to the left. */
  tilt: number;
}

export interface PhotoText extends Position {
  /** Places are in dots on the photo as `drawPhoto` draws it. */
  lines: ReadLine[];
  /** Text that stands on its side. Places are on the photo when it is turned to make it level. */
  sideways: Record<Sideways, ReadLine[]>;
}

export interface TextReader {
  read(photo: ImageBitmap): Promise<PhotoText>;
}

/** The longest side of the photo that lines are cut from. Small print needs it. */
const LONGEST_SIDE = 3000;
/** The longest side of the photo in which lines are looked for. More is only slower. */
const FIND_SIDE = 1920;
/** Very large letters are only seen as text when they are small. This look is quick. */
const SECOND_FIND_SIDE = 960;
/** The model that reads was trained on lines of this height. */
const LINE_HEIGHT = 48;
const LONGEST_LINE = 3200;
/** Below this, a line is more likely to be part of a picture. */
const LEAST_CHANCE = 0.3;
/** Text on its side, and text that only the second look found, has to be clearer than that. */
const CLEAR_CHANCE = 0.8;
/** A line that is read less clearly than this gets a second look with more contrast. */
const SURE_CHANCE = 0.97;

/** The colours that the models were trained with, in the order blue, green and red. */
const FIND_COLOURS = { mean: [0.485, 0.456, 0.406], spread: [0.229, 0.224, 0.225] };
const READ_COLOURS = { mean: [0.5, 0.5, 0.5], spread: [0.5, 0.5, 0.5] };

/** Loads PaddleOCR from our own site: one model that finds lines, and one that reads them. */
export async function loadReader(assetsUrl: string): Promise<TextReader> {
  const base = new URL(assetsUrl, location.href).href;
  const engineUrl = `${base}ort.wasm.min.mjs`;
  // Loaded as it is, because the engine starts its own helpers from its own files.
  const engine = (await import(
    /* webpackIgnore: true */ /* turbopackIgnore: true */ /* @vite-ignore */ engineUrl
  )) as Engine;
  engine.env.wasm.wasmPaths = base;
  // More than four gain little, and a phone needs the rest for itself.
  engine.env.wasm.numThreads = crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency) : 1;
  const [finder, reader, letters] = await Promise.all([
    load(`${base}find.bin`).then((model) => engine.InferenceSession.create(model)),
    load(`${base}read.bin`).then((model) => engine.InferenceSession.create(model)),
    get(`${base}letters.json`).then((response) => response.json() as Promise<Letters>),
  ]);
  return {
    async read(photo) {
      let turns = 0;
      let canvas = drawPhoto(photo, { turns, tilt: 0 });
      const find = (side = FIND_SIDE) => findLines(canvas, side, finder, engine);
      const readCut = async (line: OffscreenCanvas) => {
        const { data, dims } = await run(reader, toTensor(line, READ_COLOURS, engine));
        return lettersIn(data as Float32Array, dims[1] as number, letters);
      };
      const read = (box: TextBox) => readCut(cutLine(canvas, box));
      /** Reads a doubtful line once more, and keeps what is clearer. */
      const readTwice = async (box: TextBox) => {
        const first = await read(box);
        if (averageChance(first) >= SURE_CHANCE) return first;
        const line = cutLine(canvas, box);
        strengthen(line, LINE_HEIGHT * 2);
        const second = await readCut(line);
        return averageChance(second) > averageChance(first) ? second : first;
      };
      const turn = (quarters: number) => {
        turns += quarters;
        canvas.width = canvas.height = 0;
        canvas = drawPhoto(photo, { turns, tilt: 0 });
      };

      let boxes = await find();
      const tall = boxes.filter(({ width, height }) => height > width * 1.5);
      if (tall.length > boxes.length / 2) {
        turn(1);
        boxes = await find();
      }
      if (await isUpsideDown(boxes, read)) {
        turn(2);
        boxes = await find();
      }

      const tilt = middleOf(
        boxes.filter(({ width, height }) => width > height * 4).map(({ angle }) => angle),
      );
      const middle = { x: canvas.width / 2, y: canvas.height / 2 };
      const size = { width: canvas.width, height: canvas.height };
      const lines: ReadLine[] = [];
      const sideways: PhotoText['sideways'] = { up: [], down: [] };
      const keep = (to: ReadLine[], found: ReadLetter[], box: TextBox) => {
        const line = toReadLine(found, box);
        if (line.words.length > 0) to.push(line);
      };
      for (const box of boxes) {
        const found = await readTwice(box);
        const chance = averageChance(found);
        const way = mayBeSideways(box) && (await readSideways(box, read));
        if (way && way.chance > Math.max(chance, CLEAR_CHANCE)) {
          const level = turned(alongSideways(box, way.way), -tilt, middle);
          keep(sideways[way.way], way.found, madeLevel(level, way.way, size));
        } else if (chance >= LEAST_CHANCE) {
          keep(lines, found, turned(box, -tilt, middle));
        }
      }
      for (const box of await find(SECOND_FIND_SIDE)) {
        if (isCovered(box, boxes)) continue;
        const found = await read(box);
        if (averageChance(found) >= CLEAR_CHANCE) keep(lines, found, turned(box, -tilt, middle));
      }
      // A faint stamp may not have been seen as text at all.
      const seen = [...boxes];
      for (const box of await findLines(canvas, FIND_SIDE, finder, engine, true)) {
        if (isCovered(box, seen)) continue;
        const line = cutLine(canvas, box);
        strengthen(line, LINE_HEIGHT * 2);
        const found = await readCut(line);
        if (averageChance(found) >= CLEAR_CHANCE) keep(lines, found, turned(box, -tilt, middle));
      }
      canvas.width = canvas.height = 0;
      return { turns, tilt, lines, sideways };
    },
  };
}

async function get(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`${url}: ${response.status}`);
  return response;
}

/** The models are stored as gzip, under a name that no server unpacks by itself. */
async function load(url: string): Promise<ArrayBuffer> {
  const { body } = await get(url);
  const unpacked = (body as ReadableStream<BufferSource>).pipeThrough(
    new DecompressionStream('gzip'),
  );
  return new Response(unpacked).arrayBuffer();
}

async function run(model: InferenceSession, input: Tensor): Promise<Tensor> {
  const results = await model.run({ [model.inputNames[0] as string]: input });
  return results[model.outputNames[0] as string] as Tensor;
}

/** Draws a photo upright, at the size that lines are cut from. */
export function drawPhoto(photo: ImageBitmap, { turns, tilt }: Position): OffscreenCanvas {
  const isTurned = turns % 2 === 1;
  const [width, height] = isTurned ? [photo.height, photo.width] : [photo.width, photo.height];
  // A small photo is enlarged, so that a line has enough dots to follow its bend.
  const zoom = LONGEST_SIDE / Math.max(width, height);
  const { canvas, context } = newCanvas(width * zoom, height * zoom);
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((turns * Math.PI) / 2 - tilt);
  context.scale(zoom, zoom);
  context.drawImage(photo, -photo.width / 2, -photo.height / 2);
  return canvas;
}

async function findLines(
  photo: OffscreenCanvas,
  longestSide: number,
  finder: InferenceSession,
  engine: Engine,
  withMoreContrast = false,
) {
  const zoom = longestSide / Math.max(photo.width, photo.height);
  // The model only takes sizes that 32 divides.
  const [width, height] = [photo.width, photo.height].map(
    (side) => Math.max(1, Math.round((side * zoom) / 32)) * 32,
  ) as [number, number];
  const { canvas, context } = newCanvas(width, height);
  context.drawImage(photo, 0, 0, width, height);
  if (withMoreContrast) strengthen(canvas, 96);
  const { data } = await run(finder, toTensor(canvas, FIND_COLOURS, engine));
  const [across, down] = [photo.width / width, photo.height / height];
  return findBoxes(data as Float32Array, width, height).map((box): TextBox => ({
    x: box.x * across,
    y: box.y * down,
    width: box.width * across,
    height: box.height * down,
    angle: box.angle,
    bend: box.bend / across,
  }));
}

type Read = (box: TextBox) => Promise<ReadLetter[]>;

/** Reads a tall box to the top and to the foot, and gives the clearer one. */
async function readSideways(box: TextBox, read: Read) {
  const ways: { way: Sideways; found: ReadLetter[]; chance: number }[] = [];
  for (const way of ['up', 'down'] as const) {
    const found = await read(alongSideways(box, way));
    // One letter on its side often looks like another letter.
    if (found.length > 2) ways.push({ way, found, chance: averageChance(found) });
  }
  return ways.sort((a, b) => b.chance - a.chance)[0];
}

/** Reads the longest lines both ways up. The right way is much clearer. */
async function isUpsideDown(boxes: TextBox[], read: Read): Promise<boolean> {
  const longest = [...boxes].sort((a, b) => b.width / b.height - a.width / a.height).slice(0, 6);
  let better = 0;
  for (const box of longest) {
    const over = { ...box, angle: box.angle + Math.PI, bend: -box.bend };
    better += averageChance(await read(over)) - averageChance(await read(box));
  }
  return better > 0;
}

/** Cuts a line out of the photo, level and straight, at the height that the model reads. */
function cutLine(photo: OffscreenCanvas, box: TextBox): OffscreenCanvas {
  const { x, y, width, height, angle, bend } = box;
  const length = Math.min(LONGEST_LINE, Math.max(LINE_HEIGHT / 3, (LINE_HEIGHT * width) / height));
  // The ends of a bent line are this much lower than its middle, in dots of the model.
  const drop = (bend * (width / 2) ** 2 * LINE_HEIGHT) / height;
  const room = Math.abs(drop) < 1.5 ? 0 : Math.ceil(Math.abs(drop));
  const { canvas, context } = newCanvas(length, LINE_HEIGHT + 2 * room);
  context.translate(canvas.width / 2, canvas.height / 2);
  context.scale(canvas.width / width, LINE_HEIGHT / height);
  context.rotate(-angle);
  context.drawImage(photo, -x, -y);
  if (room === 0) return canvas;

  const level = newCanvas(canvas.width, LINE_HEIGHT);
  const strip = 4;
  for (let left = 0; left < canvas.width; left += strip) {
    const from = (left + strip / 2) / (canvas.width / 2) - 1;
    const top = room + drop * from * from;
    level.context.drawImage(canvas, left, top, strip, LINE_HEIGHT, left, 0, strip, LINE_HEIGHT);
  }
  return level.canvas;
}

function strengthen(canvas: OffscreenCanvas, cell: number) {
  const context = contextOf(canvas);
  const picture = context.getImageData(0, 0, canvas.width, canvas.height);
  stretchContrast(picture.data, canvas.width, canvas.height, cell);
  context.putImageData(picture, 0, 0);
}

/** Colours as the models want them: all blue values first, then green, then red. */
function toTensor(
  canvas: OffscreenCanvas,
  { mean, spread }: typeof FIND_COLOURS,
  engine: Engine,
): Tensor {
  const { width, height } = canvas;
  const { data } = contextOf(canvas).getImageData(0, 0, width, height);
  const dots = width * height;
  const values = new Float32Array(dots * 3);
  for (let colour = 0; colour < 3; colour++) {
    const [middle, range] = [mean[colour] as number, spread[colour] as number];
    for (let dot = 0; dot < dots; dot++) {
      const value = (data[dot * 4 + 2 - colour] as number) / 255;
      values[colour * dots + dot] = (value - middle) / range;
    }
  }
  return new engine.Tensor('float32', values, [1, 3, height, width]);
}

/** Moves a box along when the photo is turned around its middle. */
function turned(box: TextBox, by: number, middle: { x: number; y: number }): TextBox {
  const [across, down] = [box.x - middle.x, box.y - middle.y];
  const [cos, sin] = [Math.cos(by), Math.sin(by)];
  return {
    ...box,
    x: middle.x + across * cos - down * sin,
    y: middle.y + across * sin + down * cos,
    angle: box.angle + by,
  };
}

const middleOf = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

function newCanvas(width: number, height: number) {
  const canvas = new OffscreenCanvas(Math.round(width), Math.round(height));
  const context = contextOf(canvas);
  context.imageSmoothingQuality = 'high';
  return { canvas, context };
}

function contextOf(canvas: OffscreenCanvas): OffscreenCanvasRenderingContext2D {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('No room for the photo');
  return context;
}
