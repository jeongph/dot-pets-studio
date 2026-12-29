import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { before, test } from 'node:test';
import { init as initDecoder } from '@jsquash/webp/decode.js';
import { init as initEncoder } from '@jsquash/webp/encode.js';
import { loadCodec } from '../site/webp-codec.ts';
import { Art } from '../src/maker/art.ts';
import { Coat } from '../src/maker/coat.ts';
import { colorGap } from '../src/maker/color.ts';
import { asSpecies, looksOf, looksSame, shuffled } from '../src/maker/looks.ts';
import { packPet } from '../src/maker/pack.ts';
import { poseOf } from '../src/maker/poses.ts';
import { installPrompt } from '../src/maker/prompt.ts';
import {
  CHOICE_FIELDS,
  CHOICES,
  COLOR_FIELDS,
  DEFAULT_RECIPE,
  fromHash,
  MAX_NAME_LENGTH,
  optionsFor,
  petId,
  readRecipe,
  settle,
  toHash,
  type PetRecipe,
} from '../src/maker/recipe.ts';
import { CELL_HEIGHT, CELL_WIDTH, renderCell, renderSheet } from '../src/maker/render.ts';
import { v3 } from '../src/spec/index.ts';
import { unpackPetZip } from '../src/studio/pet-zip.ts';
import { validatePet } from '../src/studio/validate.ts';
import { decodeImage } from '../src/studio/webp.ts';
import { projectRoot } from './helpers.ts';

/** 화면이 쓰는 WebP 코덱을 Node에서도 쓸 수 있게 WebAssembly와 ImageData를 준비한다. */
before(async () => {
  Object.assign(globalThis, {
    ImageData: class {
      data: Uint8ClampedArray;
      width: number;
      height: number;
      constructor(data: Uint8ClampedArray, width: number, height: number) {
        this.data = data;
        this.width = width;
        this.height = height;
      }
    },
  });
  const packageDir = path.dirname(createRequire(import.meta.url).resolve('@jsquash/webp/encode.js'));
  const load = async (file: string) => WebAssembly.compile(await readFile(path.join(packageDir, 'codec', file)));
  await initEncoder(await load('enc/webp_enc.wasm'));
  await initDecoder(await load('dec/webp_dec.wasm'));
});

test('설치를 부탁하는 문장은 기존 펫을 덮어쓰지 말라고 한다', () => {
  const text = installPrompt({ id: 'cat-0000000', fileName: 'cat-0000000.zip' });
  assert.match(text, /이미 있으면 덮어쓰지 말고 알려 주세요/);
  assert.ok(text.includes('cat-0000000.zip') && text.includes('.codex/pets'));
});

test('읽지 못한 항목만 기본값으로 채운다', () => {
  const recipe = readRecipe({ ...DEFAULT_RECIPE, name: ' ', species: 'dog', fur: 'orange', tail: 'huge', socks: 'no', eyes: '#ABC' });
  assert.deepEqual(recipe, { ...DEFAULT_RECIPE, species: 'dog', socks: 'no', eyes: '#aabbcc' });
  for (const raw of [null, 'cat', [DEFAULT_RECIPE]]) assert.equal(readRecipe(raw), null);
});

test('이름은 한 줄로 다듬고 길이를 맞춘다', () => {
  const nameOf = (name: unknown) => readRecipe({ ...DEFAULT_RECIPE, name })!.name;
  assert.equal(nameOf('  나비\n\u0000 공주 '), '나비 공주');
  assert.equal([...nameOf('🐱'.repeat(50))].length, MAX_NAME_LENGTH);
  // 검은 고양이처럼 여러 글자를 이어 만든 이모지는 풀지 않는다. 이모지를 잇지 않는 연결 문자는 지운다.
  for (const name of ['까망 🐈\u200d⬛', '👩🏽\u200d💻 집사', '🏳️\u200d🌈']) assert.equal(nameOf(name), name);
  assert.equal(nameOf('나\u200d비\u200d'), '나 비');
  // 길이를 맞추며 이모지 가운데를 자르면 연결 문자만 끝에 남지 않게 한다.
  assert.equal(nameOf(`${'가'.repeat(18)}🐈\u200d⬛`), `${'가'.repeat(18)}🐈`);
});

test('물려받은 속성 이름은 값으로 치지 않는다', () => {
  assert.equal(readRecipe({ ...DEFAULT_RECIPE, species: 'constructor' })!.species, 'cat');
});

test('주소에 남긴 펫을 그대로 되살린다', () => {
  const recipe: PetRecipe = { ...DEFAULT_RECIPE, name: '나비 & "공주" #1 100%', species: 'rabbit', pattern: 'solid', tail: 'short' };
  assert.deepEqual(fromHash(toHash(recipe)), recipe);
  for (const hash of ['', '#pet=', '#pet=%', '#pet=%7B', '#other']) assert.equal(fromHash(hash), null, hash);
});

test('같은 펫은 id가 같고 하나라도 바꾸면 달라진다', () => {
  assert.equal(petId({ ...DEFAULT_RECIPE }), petId(DEFAULT_RECIPE));
  const changed = [
    { ...DEFAULT_RECIPE, name: '치즈2' },
    ...CHOICE_FIELDS.map((field) => ({
      ...DEFAULT_RECIPE,
      [field]: CHOICES[field].options.find(({ value }) => value !== DEFAULT_RECIPE[field])!.value,
    })),
    ...COLOR_FIELDS.map((field) => ({ ...DEFAULT_RECIPE, [field]: '#010203' })),
  ];
  const ids = [DEFAULT_RECIPE, ...changed].map((recipe) => petId(recipe as PetRecipe));
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^(cat|dog|rabbit)-[a-z0-9]{7}$/);
});

const SPECIES = ['cat', 'dog', 'rabbit'] as const;

test('목록의 모습은 모두 고를 수 있는 값으로 이루어지고 서로 다르다', () => {
  const pets = SPECIES.flatMap((species) => looksOf(DEFAULT_RECIPE, species));
  for (const { recipe, label } of pets) assert.deepEqual(readRecipe(recipe), recipe, label);
  assert.equal(new Set(pets.map(({ recipe }) => petId(recipe))).size, pets.length);
  assert.equal(new Set(pets.map(({ label }) => label)).size, pets.length);
});

test('아무거나 고를 때는 같은 동물의 목록에서만 고르고, 이름을 남기고, 같은 털을 다시 고르지 않는다', () => {
  const looks = new Set(SPECIES.flatMap((species) => looksOf(DEFAULT_RECIPE, species)).map(({ recipe }) => petId(recipe)));
  let current: PetRecipe = DEFAULT_RECIPE;
  for (let i = 0; i < 300; i += 1) {
    if (i % 100 === 0) current = looksOf(DEFAULT_RECIPE, SPECIES[i / 100]!)[0]!.recipe;
    const { recipe } = shuffled(current);
    assert.equal(recipe.species, current.species);
    const { accessory, accessoryColor } = DEFAULT_RECIPE;
    assert.ok(looks.has(petId({ ...recipe, accessory, accessoryColor })), JSON.stringify(recipe));
    assert.notDeepEqual([recipe.fur, recipe.pattern], [current.fur, current.pattern]);
    current = recipe;
  }
});

test('이름과 그림에 나오지 않는 색만 다르면 같은 모습으로 본다', () => {
  assert.ok(looksSame(DEFAULT_RECIPE, { ...DEFAULT_RECIPE, name: '나비' }));
  const cells = ['idle/0', 'running-right/1', 'up/1'].map((key) => v3.cells.find((cell) => cell.key === key)!);
  const drawing = (recipe: PetRecipe) => Buffer.concat(cells.map((cell) => Buffer.from(renderCell(recipe, cell).data)));
  for (const { recipe, label } of SPECIES.flatMap((species) => looksOf(DEFAULT_RECIPE, species))) {
    for (const field of COLOR_FIELDS) {
      const other = { ...recipe, [field]: '#2fd0a8' };
      assert.equal(looksSame(recipe, other), drawing(recipe).equals(drawing(other)), `${label}: ${field}`);
    }
  }
  for (const changed of [{ socks: 'no' }, { eyes: '#010203' }, { accessory: 'none' }] as const) assert.ok(!looksSame(DEFAULT_RECIPE, { ...DEFAULT_RECIPE, ...changed }));
  // 처음 보이는 펫도 목록에 있어야 화면에서 고른 것으로 보인다.
  assert.ok(looksOf(DEFAULT_RECIPE, 'cat').some(({ recipe }) => looksSame(recipe, DEFAULT_RECIPE)));
});

test('동물을 바꾸면 털색이 비슷한 모습이 되고 이름과 소품은 남는다', () => {
  const to = (recipe: PetRecipe, species: PetRecipe['species']) => asSpecies(recipe, species)!;
  assert.equal(asSpecies(DEFAULT_RECIPE, 'cat'), null, '같은 동물이면 바꾸지 않는다');
  const dog = to({ ...DEFAULT_RECIPE, name: '콩이' }, 'dog').recipe;
  assert.deepEqual([dog.name, dog.accessory, dog.accessoryColor, dog.pattern, dog.nose], ['콩이', 'bell', DEFAULT_RECIPE.accessoryColor, 'solid', 'dark']);
  assert.equal(to(dog, 'cat').label, '치즈 태비');
  assert.equal(to({ ...DEFAULT_RECIPE, fur: '#3a3846', pattern: 'solid' }, 'rabbit').label, '검은 토끼');
  assert.equal(to({ ...DEFAULT_RECIPE, fur: '#ffffff', pattern: 'patches' }, 'rabbit').label, '갈색 더치');
  const look = (species: PetRecipe['species'], name: string) => looksOf(DEFAULT_RECIPE, species).find(({ label }) => label === name)!.recipe;
  assert.equal(to(look('dog', '초코 래브라도'), 'rabbit').label, '하바나');
  assert.equal(to(look('dog', '골든 리트리버'), 'cat').label, '치즈 태비');
  assert.equal(to(look('rabbit', '히말라얀'), 'cat').label, '샴');
});

test('어느 쪽에서 봐도 얼룩이 몸의 같은 쪽에 있다', () => {
  const calico: PetRecipe = { ...DEFAULT_RECIPE, fur: '#ffffff', pattern: 'calico', patternColor: '#34323f', light: 'none', socks: 'no' };
  const [facingRight, facingLeft] = [new Coat(calico), new Coat(calico, true)];
  // 정면에서 볼 때 왼쪽 엉덩이. 오른쪽을 보고 서면 이쪽 옆구리가 보이고, 뒤에서는 오른쪽에 있다.
  const left = [facingRight.body(-8, 3, 'front'), facingRight.body(-7, -2, 'side'), facingRight.body(-7, -2, 'back-side'), facingRight.body(7, 0, 'back')];
  const right = [facingRight.body(8, 4, 'front'), facingLeft.body(-7, -2, 'side'), facingLeft.body(-7, -2, 'back-side'), facingRight.body(-7, 0, 'back')];
  assert.deepEqual([...new Set(left)], [facingRight.mark]);
  assert.deepEqual([...new Set(right)], [facingRight.second]);
  assert.notEqual(facingRight.mark, facingRight.second);
});

const cellOf = (key: string) => v3.cells.find((cell) => cell.key === key)!;

/** 이 색으로 칠한 도트의 [가로, 세로] 목록 */
function dotsOf({ data }: { data: Uint8Array }, color: string): Array<[number, number]> {
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16));
  const found: Array<[number, number]> = [];
  for (let at = 0; at < data.length; at += 4) {
    if (data[at + 3] && data[at] === r && data[at + 1] === g && data[at + 2] === b) found.push([(at / 4) % CELL_WIDTH, Math.floor(at / 4 / CELL_WIDTH)]);
  }
  return found;
}

const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** 정면에서 볼 때 왼쪽은 붉고 오른쪽은 푸른 펫. 얼룩의 좌우가 맞는지 색으로 알 수 있다. */
const RED = '#ff8080';
const BLUE = '#8080ff';
const halfPet = (species: PetRecipe['species']): PetRecipe => ({
  ...DEFAULT_RECIPE, species, fur: RED, pattern: 'half', patternColor: BLUE, light: 'none', socks: 'no', tail: 'short', accessory: 'bow', accessoryColor: '#00ff00', eyes: '#4a2f27',
});

/** 귀, 얼굴, 몸, 발이 있는 높이 */
const BANDS = { 귀: [0, 10], 얼굴: [14, 26], 몸: [35, 42], 발: [45, 50] } as const;

test('반반 무늬와 리본은 어느 쪽에서 봐도 몸의 같은 쪽에 있다', () => {
  for (const species of SPECIES) {
    const across = (key: string, color: string, [top, bottom]: readonly [number, number]) =>
      dotsOf(renderCell(halfPet(species), cellOf(key)), color).filter(([, y]) => y >= top && y < bottom).map(([x]) => x);
    // 다가오거나 앉으면 푸른 쪽이 화면 오른쪽에, 멀어지면 왼쪽에 있다.
    for (const [keys, sign] of [
      [['neutral', 'down/0', 'down-right/0', 'down-left/0'], 1],
      [['up/0', 'up-right/0', 'up-left/0'], -1],
    ] as const) {
      for (const key of keys) {
        const aside = key.includes('-');
        for (const [name, band] of Object.entries(BANDS)) {
          // 비스듬한 칸에서는 꼬리가 몸 옆으로 나와 몸의 평균을 흐린다.
          if (aside && name === '몸') continue;
          const [red, blue] = [across(key, RED, band), across(key, BLUE, band)];
          assert.ok(red.length > 0 && blue.length > 0 && (mean(blue) - mean(red)) * sign > 0, `${species} ${key} ${name}`);
        }
        assert.ok((mean(across(key, '#00ff00', [0, 30])) - mean(across(key, RED, BANDS.얼굴))) * sign > 0, `${species} ${key} 리본`);
      }
    }
    // 오른쪽으로 가면 붉은 쪽이, 왼쪽으로 가면 푸른 쪽이 보인다.
    for (const [key, near, far] of [['running-right/0', RED, BLUE], ['running-left/0', BLUE, RED]] as const) {
      for (const name of ['얼굴', '몸'] as const) {
        assert.ok(across(key, near, BANDS[name]).length > across(key, far, BANDS[name]).length * 3, `${species} ${key} ${name}`);
      }
    }
    const bow = (key: string) => across(key, '#00ff00', [0, 30]).length;
    assert.ok(bow('running-left/0') > bow('running-right/0'), `${species}: 리본이 먼 쪽 귀에 있으면 덜 보인다`);
  }
});

/** 도장을 찍을 때마다 바뀐 도트의 앞뒤 색을 남기는 판 */
class WatchedArt extends Art {
  readonly stamps: Array<{ letters: string; changed: Array<{ letter: string; from: string | null; to: string }> }> = [];
  loose = 0;

  override stamp(...args: Parameters<Art['stamp']>): void {
    const [x, y, rows] = args;
    const [left, top] = [Math.round(x - rows[0]!.length / 2), Math.round(y - rows.length / 2)];
    const at = rows.flatMap((row, dy) => [...row].map((letter, dx) => ({ letter, x: left + dx, y: top + dy })));
    const before = at.map((dot) => this.get(dot.x, dot.y));
    super.stamp(...args);
    const changed = at.map((dot, i) => ({ letter: dot.letter, from: before[i]!, to: this.get(dot.x, dot.y)! })).filter(({ from, to }) => from !== to);
    this.stamps.push({ letters: [...new Set(at.map(({ letter }) => letter))].filter((letter) => letter !== '.').sort().join(''), changed });
  }

  override outline(color: string): void {
    this.loose = this.pieces().length - 1;
    super.outline(color);
  }
}

function watch(recipe: PetRecipe, key: string): WatchedArt {
  const art = new WatchedArt(CELL_WIDTH, CELL_HEIGHT);
  renderCell(recipe, cellOf(key), art);
  return art;
}

const plainLooks = (species: PetRecipe['species']) => looksOf({ ...DEFAULT_RECIPE, accessory: 'none' }, species);

test('몸에서 떨어진 조각이 없다', () => {
  for (const species of SPECIES) {
    const pets = plainLooks(species).map(({ recipe }) => recipe);
    for (const { value: tail } of optionsFor(species, 'tail')) {
      for (const { value: build } of CHOICES.build.options) for (const { value: coat } of CHOICES.coat.options) pets.push({ ...pets[0]!, tail, build, coat } as PetRecipe);
    }
    for (const recipe of pets) for (const { key } of v3.cells) assert.equal(watch(recipe, key).loose, 0, `${JSON.stringify(recipe)} ${key}`);
  }
});

test('앉은 모습의 눈물, 홍조, 표정은 몸 위에만 찍힌다', () => {
  for (const species of SPECIES) {
    for (const { recipe, label } of plainLooks(species)) {
      for (const { key } of v3.cells.filter((cell) => poseOf(cell).kind === 'sit')) {
        const { stamps } = watch(recipe, key);
        for (const { letters, changed } of stamps) {
          // 장모의 앞머리는 머리 위로 솟고, 옆을 볼 때 코와 혀는 얼굴 밖으로 조금 나온다.
          const allowed = ['F', 'HK', 'DT'].includes(letters) || letters.includes('N') ? 2 : 0;
          assert.ok(changed.filter(({ from }) => from === null).length <= allowed, `${label} ${key} ${letters}`);
        }
        if (key.startsWith('failed/')) {
          const tears = stamps.filter(({ letters }) => letters === 'ST');
          // 흰 털 위에 찍힌 흰 점은 바뀐 것으로 세지 않는다.
          assert.ok(tears.length === 2 && tears.every(({ changed }) => changed.length >= 7), `${label} ${key}: 눈물이 온전하다`);
        }
      }
    }
  }
});

test('감은 눈과 입의 선이 밑의 털과 나뉘어 보인다', () => {
  const pets = SPECIES.flatMap((species) => plainLooks(species).flatMap(({ recipe }) => [recipe, { ...recipe, light: 'both' as const }]));
  for (const recipe of pets) {
    for (const key of ['idle/2', 'waving/1', 'failed/1']) {
      const lines = watch(recipe, key).stamps.filter(({ letters }) => letters === 'L');
      assert.ok(lines.length >= 2, `${key}: 감은 눈 둘`);
      for (const { changed } of lines) {
        assert.ok(changed.length >= 5, `${JSON.stringify(recipe)} ${key}: 선이 끊기지 않는다`);
        for (const { from, to } of changed) assert.ok(colorGap(from!, to) > 0.2, `${JSON.stringify(recipe)} ${key}: ${from} 위의 ${to}`);
      }
    }
  }
});

test('안경은 눈을 가리지 않고 두르며 어떤 털에서도 보인다', () => {
  for (const species of SPECIES) {
    const plain = { ...DEFAULT_RECIPE, species, eyes: '#00ff00', accessory: 'none' } as const;
    for (const cell of v3.cells) {
      const pose = poseOf(cell);
      // 뒷모습, 감은 눈, 돋보기로 가린 눈은 견줄 수 없다.
      if (pose.kind === 'walk' ? pose.view.startsWith('back') : pose.eyes !== 'open' || pose.prop === 'lens') continue;
      const eyes = dotsOf(renderCell(plain, cell), '#00ff00');
      const worn = renderCell({ ...plain, accessory: 'glasses', accessoryColor: '#ff00ff' }, cell);
      assert.ok(eyes.length > 0);
      assert.deepEqual(dotsOf(worn, '#00ff00'), eyes, `${species} ${cell.key}`);
      const frame = dotsOf(worn, '#ff00ff');
      for (const axis of [0, 1] as const) {
        const [inner, outer] = [eyes, frame].map((dots) => dots.map((dot) => dot[axis]));
        assert.ok(Math.min(...outer!) < Math.min(...inner!) && Math.max(...outer!) > Math.max(...inner!), `${species} ${cell.key}`);
      }
    }
    for (const { recipe, label } of plainLooks(species)) {
      for (const accessoryColor of ['#2c2a38', '#ffffff']) {
        for (const key of ['neutral', 'running-right/0', 'running-left/0']) {
          const [bare, worn] = [recipe, { ...recipe, accessory: 'glasses', accessoryColor } as PetRecipe].map((pet) => {
            const art = new Art(CELL_WIDTH, CELL_HEIGHT);
            renderCell(pet, cellOf(key), art);
            return art;
          });
          const gaps: number[] = [];
          for (let y = 0; y < CELL_HEIGHT; y += 1) {
            for (let x = 0; x < CELL_WIDTH; x += 1) {
              const [from, to] = [bare!.get(x, y), worn!.get(x, y)];
              if (from && to && from !== to) gaps.push(colorGap(from, to));
            }
          }
          const clear = gaps.filter((gap) => gap > 0.1).length / gaps.length;
          assert.ok(clear > 0.5, `${label} ${accessoryColor} ${key}: 보이는 테 ${clear.toFixed(2)}`);
        }
      }
    }
  }
});

test('포인트 무늬의 진한 털은 눈을 덮지 않고, 밝은 입가를 고르면 비켜 준다', () => {
  for (const species of SPECIES) {
    const points: PetRecipe = { ...DEFAULT_RECIPE, species, pattern: 'points', light: 'none' };
    const coat = new Coat(points);
    for (const x of [-8.5, -4.5, 4.5, 8.5]) for (const y of [-1, 0, 1, 2]) assert.equal(coat.head(x, y), coat.fur, `${species} ${x}, ${y}`);
    assert.equal(coat.head(0, 4), coat.mark);
    assert.equal(new Coat({ ...points, light: 'face' }).head(0, 4), coat.fur);
  }
});

test('동물마다 몸의 윤곽이 다르다', () => {
  // 색과 무늬를 지우고 귀가 있는 머리 위쪽을 가려도 어느 동물인지 나뉘어야 한다.
  const outline = (species: PetRecipe['species'], key: string) => {
    const { data } = renderCell({ ...DEFAULT_RECIPE, species, pattern: 'solid', tail: 'short', accessory: 'none' }, v3.cells.find((cell) => cell.key === key)!);
    return Array.from({ length: CELL_WIDTH * (CELL_HEIGHT - 16) }, (_, i) => data[(i + CELL_WIDTH * 16) * 4 + 3]! > 0);
  };
  for (const key of ['neutral', 'running-right/1', 'down/0']) {
    for (const [a, b] of [['cat', 'dog'], ['dog', 'rabbit'], ['rabbit', 'cat']] as const) {
      const [one, two] = [outline(a, key), outline(b, key)];
      const either = one.filter((on, i) => on || two[i]).length;
      const differ = one.filter((on, i) => on !== two[i]).length;
      assert.ok(differ / either > 0.1, `${key}: ${a}와 ${b}의 차이 ${(differ / either).toFixed(3)}`);
    }
  }
});

test('선택지를 하나씩 바꾸면 그림이 달라지고, 칸마다 그림이 있고 가장자리에 닿지 않는다', () => {
  for (const species of ['cat', 'dog', 'rabbit'] as const) {
    for (const field of CHOICE_FIELDS.filter((name) => name !== 'species')) {
      const drawn = new Map<string, string>();
      for (const { value } of optionsFor(species, field)) {
        const recipe = settle({ ...DEFAULT_RECIPE, species, build: 'chubby', [field]: value } as PetRecipe);
        const hash = createHash('sha256');
        for (const cell of v3.cells) {
          const { data } = renderCell(recipe, cell);
          hash.update(data);
          let painted = 0;
          let touching = 0;
          for (let y = 0; y < CELL_HEIGHT; y += 1) {
            for (let x = 0; x < CELL_WIDTH; x += 1) {
              if (data[(y * CELL_WIDTH + x) * 4 + 3] === 0) continue;
              painted += 1;
              if (x === 0 || y === 0 || x === CELL_WIDTH - 1 || y === CELL_HEIGHT - 1) touching += 1;
            }
          }
          assert.ok(painted > 200 && touching === 0, `${JSON.stringify(recipe)} ${cell.key}: 칠한 점 ${painted}, 가장자리 ${touching}`);
        }
        const digest = hash.digest('hex');
        assert.equal(drawn.get(digest), undefined, `${species}의 ${field}: ${value}와 그림이 같다`);
        drawn.set(digest, value);
      }
    }
  }
});

test('그 동물에게 없는 무늬와 꼬리는 가까운 값으로 옮긴다', () => {
  assert.equal(settle({ ...DEFAULT_RECIPE, species: 'rabbit', tail: 'long' }).tail, 'short');
  assert.equal(settle({ ...DEFAULT_RECIPE, species: 'rabbit', tail: 'fluffy' }).tail, 'fluffy');
  assert.equal(settle({ ...DEFAULT_RECIPE, tail: 'curled' }).tail, 'curled');
  assert.equal(readRecipe({ ...DEFAULT_RECIPE, species: 'rabbit' })?.tail, 'short');
  assert.equal(settle({ ...DEFAULT_RECIPE, species: 'rabbit' }).pattern, 'solid');
  assert.equal(settle({ ...DEFAULT_RECIPE, species: 'dog', pattern: 'calico' }).pattern, 'patches');
  assert.equal(settle(DEFAULT_RECIPE), DEFAULT_RECIPE);
});

test('브라우저 코덱으로 만든 ZIP이 로컬 검사를 통과하고 그림이 그대로다', async () => {
  const recipes: PetRecipe[] = [
    DEFAULT_RECIPE,
    { ...DEFAULT_RECIPE, name: '콩이', species: 'dog', pattern: 'spots', coat: 'curly', ears: 'down', accessory: 'scarf' },
    { ...DEFAULT_RECIPE, name: '눈송이', species: 'rabbit', pattern: 'half', tail: 'short', build: 'chubby', accessory: 'glasses' },
  ];
  const codec = await loadCodec();
  for (const recipe of recipes) {
    const packed = await packPet(recipe, codec);
    const files = unpackPetZip(packed.zip);
    assert.equal(files.folder, packed.id);
    const report = await validatePet(files, v3.version, packed.id);
    assert.deepEqual(report.issues, [], recipe.name);
    const decoded = await decodeImage(files.entries.get('spritesheet.webp')!);
    assert.deepEqual(Buffer.from(decoded.data), Buffer.from(renderSheet(recipe).data));
  }
});

test('웹 버전이 쓰는 코드는 Node 전용 모듈을 불러오지 않는다', async () => {
  const seen = new Set<string>();
  const visit = async (file: string): Promise<void> => {
    if (seen.has(file)) return;
    seen.add(file);
    const source = await readFile(file, 'utf8');
    for (const [, type, target] of source.matchAll(/^(?:import|export)\s+(type\s)?[^;]*?from\s+'([^']+)';/gm)) {
      if (type) continue;
      assert.ok(!/^(node:|sharp$|@napi-rs\/)/.test(target!), `${path.relative(projectRoot, file)}: ${target}`);
      if (target!.startsWith('.')) await visit(path.resolve(path.dirname(file), target!));
    }
  };
  await visit(path.join(projectRoot, 'site/App.tsx'));
  assert.ok([...seen].some((file) => file.endsWith('src/studio/inspect.ts')));
});
