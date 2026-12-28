/**
 * README 맨 위의 GIF(media/pets.gif)를 만든다. 웹 버전과 같은 코드로 그리므로,
 * 그림이나 재생 시간을 고친 뒤 `npm run readme:gif`로 다시 만들면 된다.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { parseHex, toRgb } from '../src/maker/color.ts';
import { looksOf } from '../src/maker/looks.ts';
import { DEFAULT_RECIPE, type PetRecipe } from '../src/maker/recipe.ts';
import { CELL_HEIGHT, CELL_WIDTH, renderCell } from '../src/maker/render.ts';
import { getTrack, type TrackFrame } from '../src/spec/playback.ts';
import { v3, type ActionId } from '../src/spec/v3.ts';
import { createImage, scaleUp, type RgbaImage } from '../src/studio/raster.ts';

const OUT = new URL('../media/pets.gif', import.meta.url);

const SCALE = 3;
/** 한 바퀴의 길이(ms). 더 길면 쉬기의 마지막 자세가 잠깐 비쳤다 끊긴다. */
const LOOP = 5600;
/** 브라우저는 20ms보다 짧은 GIF 프레임을 느리게 재생하므로 이 간격에 맞춘다. */
const TICK = 20;
/** 옆의 펫보다 이만큼 늦게 움직이기 시작한다. */
const STAGGER = 600;
const REPEATS = 2;

const PADDING = 4;
const GROUND = 12;
/** site/styles.css의 --sky와 --hill-near */
const SKY = '#b4c2f4';
const HILL = '#8799e2';

interface Actor {
  species: PetRecipe['species'];
  look: string;
  accessory: PetRecipe['accessory'];
  accessoryColor: string;
  action: ActionId;
}

const CAST: readonly Actor[] = [
  { species: 'cat', look: '치즈 태비', accessory: 'bell', accessoryColor: '#2f7fd6', action: 'waving' },
  { species: 'dog', look: '시바', accessory: 'scarf', accessoryColor: '#c72a5e', action: 'jumping' },
  { species: 'rabbit', look: '회색 롭이어', accessory: 'bow', accessoryColor: '#c72a5e', action: 'waiting' },
  { species: 'cat', look: '턱시도', accessory: 'glasses', accessoryColor: '#c72a5e', action: 'running' },
  { species: 'dog', look: '비글', accessory: 'collar', accessoryColor: '#2f7fd6', action: 'review' },
];

const WIDTH = CAST.length * CELL_WIDTH + PADDING * 2;
const HEIGHT = CELL_HEIGHT + PADDING * 2;

function recipeOf({ species, look, accessory, accessoryColor }: Actor): PetRecipe {
  const found = looksOf(DEFAULT_RECIPE, species).find((item) => item.label === look);
  if (!found) throw new Error(`없는 모습입니다: ${look}`);
  return { ...found.recipe, accessory, accessoryColor };
}

/** 동작을 되풀이한 뒤 남은 시간은 쉬기로 채운다. */
function stepsOf(action: ActionId): TrackFrame[] {
  const own = getTrack(v3, action).frames;
  return [...Array.from({ length: REPEATS }, () => own).flat(), ...getTrack(v3, 'idle').frames];
}

function cellAt(steps: readonly TrackFrame[], time: number): TrackFrame['cell'] {
  let end = 0;
  for (const step of steps) {
    end += step.duration;
    if (time < end) return step.cell;
  }
  return steps.at(-1)!.cell;
}

function fill(image: RgbaImage, color: string, top: number, bottom: number): void {
  const [r, g, b] = toRgb(parseHex(color)!);
  for (let i = top * image.width * 4; i < bottom * image.width * 4; i += 4) image.data.set([r, g, b, 255], i);
}

/** 투명한 픽셀은 건너뛰고 겹쳐 그린다. */
function draw(target: RgbaImage, source: RgbaImage, x: number, y: number): void {
  for (let row = 0; row < source.height; row += 1) {
    for (let col = 0; col < source.width; col += 1) {
      const from = (row * source.width + col) * 4;
      if (source.data[from + 3] === 0) continue;
      target.data.set(source.data.subarray(from, from + 4), ((y + row) * target.width + x + col) * 4);
    }
  }
}

const actors = CAST.map((actor, index) => ({
  recipe: recipeOf(actor),
  steps: stepsOf(actor.action),
  delay: index * STAGGER,
}));

const scenes: Array<{ cells: Array<TrackFrame['cell']>; duration: number }> = [];
for (let time = 0; time < LOOP; time += TICK) {
  const cells = actors.map(({ steps, delay }) => cellAt(steps, (time - delay + LOOP) % LOOP));
  const last = scenes.at(-1);
  if (last && last.cells.every((cell, i) => cell === cells[i])) last.duration += TICK;
  else scenes.push({ cells, duration: TICK });
}

const frames = scenes.map(({ cells }) => {
  const image = createImage(WIDTH, HEIGHT);
  fill(image, SKY, 0, HEIGHT - GROUND);
  fill(image, HILL, HEIGHT - GROUND, HEIGHT);
  cells.forEach((cell, i) => draw(image, renderCell(actors[i]!.recipe, cell), PADDING + i * CELL_WIDTH, PADDING));
  return scaleUp(image, SCALE);
});

const width = WIDTH * SCALE;
const pageHeight = HEIGHT * SCALE;
const gif = await sharp(Buffer.concat(frames.map(({ data }) => data)), {
  raw: { width, height: pageHeight * frames.length, channels: 4, pageHeight },
})
  .gif({ dither: 0, effort: 10, interPaletteMaxError: 0, loop: 0, delay: scenes.map(({ duration }) => duration) })
  .toBuffer();

await mkdir(new URL('.', OUT), { recursive: true });
await writeFile(OUT, gif);
console.log(`media/pets.gif: ${width}×${pageHeight}, 프레임 ${frames.length}개, ${Math.round(gif.length / 1024)}KB`);
