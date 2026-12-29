import { parseHex } from './color.ts';

/** 펫 하나를 정하는 값. 그림은 모두 여기서 나온다. */
export interface PetRecipe {
  name: string;
  species: 'cat' | 'dog' | 'rabbit';
  fur: string;
  pattern: 'solid' | 'stripes' | 'patches' | 'calico' | 'half' | 'points' | 'spots';
  patternColor: string;
  light: 'none' | 'face' | 'belly' | 'both';
  lightColor: string;
  socks: 'no' | 'yes';
  coat: 'short' | 'long' | 'curly';
  build: 'slim' | 'normal' | 'chubby';
  ears: 'up' | 'down';
  tail: 'long' | 'fluffy' | 'curled' | 'short';
  eyes: string;
  nose: 'pink' | 'dark';
  accessory: 'none' | 'collar' | 'bell' | 'scarf' | 'bow' | 'glasses';
  accessoryColor: string;
}

export type ChoiceField = 'species' | 'pattern' | 'light' | 'socks' | 'coat' | 'build' | 'ears' | 'tail' | 'nose' | 'accessory';
export type ColorField = 'fur' | 'patternColor' | 'lightColor' | 'eyes' | 'accessoryColor';

interface Option<Value extends string> {
  value: Value;
  label: string;
}

type Choices = { [Field in ChoiceField]: { label: string; options: ReadonlyArray<Option<PetRecipe[Field]>> } };

export const CHOICES: Choices = {
  species: {
    label: '동물',
    options: [
      { value: 'cat', label: '고양이' },
      { value: 'dog', label: '강아지' },
      { value: 'rabbit', label: '토끼' },
    ],
  },
  pattern: {
    label: '무늬',
    options: [
      { value: 'solid', label: '없음' },
      { value: 'stripes', label: '줄무늬' },
      { value: 'patches', label: '얼룩' },
      { value: 'calico', label: '삼색' },
      { value: 'half', label: '반반' },
      { value: 'points', label: '포인트' },
      { value: 'spots', label: '점박이' },
    ],
  },
  light: {
    label: '밝은 털',
    options: [
      { value: 'none', label: '없음' },
      { value: 'face', label: '입가' },
      { value: 'belly', label: '배' },
      { value: 'both', label: '입가와 배' },
    ],
  },
  socks: {
    label: '양말',
    options: [
      { value: 'no', label: '없음' },
      { value: 'yes', label: '신음' },
    ],
  },
  coat: {
    label: '털 모양',
    options: [
      { value: 'short', label: '짧게' },
      { value: 'long', label: '길게' },
      { value: 'curly', label: '곱슬' },
    ],
  },
  build: {
    label: '체형',
    options: [
      { value: 'slim', label: '날씬' },
      { value: 'normal', label: '보통' },
      { value: 'chubby', label: '통통' },
    ],
  },
  ears: {
    label: '귀',
    options: [
      { value: 'up', label: '쫑긋' },
      { value: 'down', label: '접힘' },
    ],
  },
  tail: {
    label: '꼬리',
    options: [
      { value: 'long', label: '길게' },
      { value: 'fluffy', label: '풍성' },
      { value: 'curled', label: '말림' },
      { value: 'short', label: '짧게' },
    ],
  },
  nose: {
    label: '코',
    options: [
      { value: 'pink', label: '분홍' },
      { value: 'dark', label: '까망' },
    ],
  },
  accessory: {
    label: '소품',
    options: [
      { value: 'none', label: '없음' },
      { value: 'collar', label: '목걸이' },
      { value: 'bell', label: '방울' },
      { value: 'scarf', label: '스카프' },
      { value: 'bow', label: '리본' },
      { value: 'glasses', label: '안경' },
    ],
  },
};

export const COLORS: Record<ColorField, { label: string; swatches: ReadonlyArray<{ color: string; label: string }> }> = {
  fur: {
    label: '털색',
    swatches: [
      { color: '#ffffff', label: '흰색' },
      { color: '#f5e3c8', label: '크림색' },
      { color: '#e9b872', label: '밝은 황토색' },
      { color: '#e58a3a', label: '주황색' },
      { color: '#b5663a', label: '적갈색' },
      { color: '#7a4a34', label: '갈색' },
      { color: '#b9bcc9', label: '밝은 회색' },
      { color: '#7d8296', label: '회색' },
      { color: '#3a3846', label: '검은색' },
    ],
  },
  patternColor: {
    label: '무늬 색',
    swatches: [
      { color: '#ffffff', label: '흰색' },
      { color: '#f0a04b', label: '밝은 주황색' },
      { color: '#c4621f', label: '진한 주황색' },
      { color: '#8a5a3c', label: '갈색' },
      { color: '#5b4038', label: '진한 갈색' },
      { color: '#8f94a8', label: '회색' },
      { color: '#565a6e', label: '진한 회색' },
      { color: '#34323f', label: '검은색' },
    ],
  },
  lightColor: {
    label: '밝은 털 색',
    swatches: [
      { color: '#ffffff', label: '흰색' },
      { color: '#fff1da', label: '크림색' },
      { color: '#f7dcb4', label: '살구색' },
      { color: '#e3e6ee', label: '밝은 회색' },
    ],
  },
  eyes: {
    label: '눈색',
    swatches: [
      { color: '#4a2f27', label: '진한 갈색' },
      { color: '#8a5a2b', label: '갈색' },
      { color: '#e0a526', label: '호박색' },
      { color: '#7fb23c', label: '연두색' },
      { color: '#3fa796', label: '청록색' },
      { color: '#4b9be0', label: '파란색' },
      { color: '#c8405a', label: '붉은색' },
      { color: '#1d1730', label: '검은색' },
    ],
  },
  accessoryColor: {
    label: '소품 색',
    swatches: [
      { color: '#e23d5b', label: '빨간색' },
      { color: '#f28b30', label: '주황색' },
      { color: '#f2c22e', label: '노란색' },
      { color: '#35a065', label: '초록색' },
      { color: '#2f7fd6', label: '파란색' },
      { color: '#7b5bd6', label: '보라색' },
      { color: '#f08fb4', label: '분홍색' },
      { color: '#2c2a38', label: '검은색' },
    ],
  },
};

export const CHOICE_FIELDS = Object.keys(CHOICES) as ChoiceField[];
export const COLOR_FIELDS = Object.keys(COLORS) as ColorField[];
export const MAX_NAME_LENGTH = 20;

export const DEFAULT_RECIPE: PetRecipe = {
  name: '치즈',
  species: 'cat',
  fur: '#f0a04b',
  pattern: 'stripes',
  patternColor: '#c4621f',
  light: 'both',
  lightColor: '#fff1da',
  socks: 'yes',
  coat: 'short',
  build: 'normal',
  ears: 'up',
  tail: 'long',
  eyes: '#7fb23c',
  nose: 'pink',
  accessory: 'bell',
  accessoryColor: '#2f7fd6',
};

/** 그 동물에게 없는 모습과, 대신 쓸 값 */
const MISSING: Record<PetRecipe['species'], { [Field in ChoiceField]?: { [Value in PetRecipe[Field]]?: PetRecipe[Field] } }> = {
  cat: {},
  dog: { pattern: { calico: 'patches' } },
  rabbit: { pattern: { calico: 'patches', stripes: 'solid' }, tail: { long: 'short', curled: 'short' } },
};

const substitute = (species: PetRecipe['species'], field: ChoiceField, value: string): string | undefined =>
  (MISSING[species][field] as Record<string, string> | undefined)?.[value];

/** 이 동물에게 고를 수 있는 값. 토끼의 긴 꼬리처럼 없는 모습은 뺀다. */
export function optionsFor(species: PetRecipe['species'], field: ChoiceField): ReadonlyArray<Option<string>> {
  return (CHOICES[field].options as ReadonlyArray<Option<string>>).filter(({ value }) => substitute(species, field, value) === undefined);
}

/** 동물을 바꿔 고를 수 없게 된 값을 고를 수 있는 값으로 옮긴다. */
export function settle(recipe: PetRecipe): PetRecipe {
  const changes = CHOICE_FIELDS.flatMap((field) => {
    const value = substitute(recipe.species, field, recipe[field]);
    return value === undefined ? [] : [[field, value]];
  });
  return changes.length === 0 ? recipe : { ...recipe, ...(Object.fromEntries(changes) as Partial<PetRecipe>) };
}

/** 이 색이 그림에 나오는지. 무늬가 없는 펫의 무늬 색처럼 쓰지 않는 색이 있다. */
export function usesColor(recipe: PetRecipe, field: ColorField): boolean {
  if (field === 'patternColor') return recipe.pattern !== 'solid';
  if (field === 'lightColor') return recipe.light !== 'none' || recipe.socks === 'yes';
  if (field === 'accessoryColor') return recipe.accessory !== 'none';
  return true;
}

export function labelOf(recipe: PetRecipe, field: ChoiceField): string {
  return CHOICES[field].options.find((option) => option.value === recipe[field])!.label;
}

/** 제어 문자처럼 이름에 남기지 않을 글자. 검은 고양이 이모지처럼 이모지를 잇는 U+200D는 남긴다. */
const HIDDEN = /([\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f]\u200d(?=\p{Extended_Pictographic}))|[\p{C}\p{Zl}\p{Zp}]/gu;

/** 제어 문자를 지우고 길이를 맞춘다. 비어 있으면 null */
function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(HIDDEN, (_, joined?: string) => joined ?? ' ').replace(/\s+/g, ' ').trim();
  return [...text].slice(0, MAX_NAME_LENGTH).join('').replace(/\u200d$/, '').trim() || null;
}

/** 바깥에서 온 값을 읽는다. 모르는 값은 기본값으로 채운다. */
export function readRecipe(raw: unknown): PetRecipe | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;
  const recipe: Record<string, string> = { ...DEFAULT_RECIPE };
  for (const field of CHOICE_FIELDS) {
    const option = CHOICES[field].options.find(({ value }) => value === source[field]);
    if (option) recipe[field] = option.value;
  }
  for (const field of COLOR_FIELDS) {
    const value = source[field];
    const color = typeof value === 'string' ? parseHex(value) : null;
    if (color) recipe[field] = color;
  }
  recipe.name = cleanName(source.name) ?? DEFAULT_RECIPE.name;
  return settle(recipe as unknown as PetRecipe);
}

/** 주소 뒤에 붙여 새로 고쳐도 남게 하는 글자. 값의 순서는 readRecipe와 상관없다. */
export function toHash(recipe: PetRecipe): string {
  return `#pet=${encodeURIComponent(JSON.stringify(recipe))}`;
}

export function fromHash(hash: string): PetRecipe | null {
  if (!hash.startsWith('#pet=')) return null;
  try {
    return readRecipe(JSON.parse(decodeURIComponent(hash.slice('#pet='.length))));
  } catch {
    return null;
  }
}

/** 같은 펫이면 같은 id가 나오고, 하나라도 바꾸면 달라져 설치한 펫을 덮어쓰지 않는다. */
export function petId(recipe: PetRecipe): string {
  let hash = 0x811c9dc5;
  const keys = ['name', ...CHOICE_FIELDS, ...COLOR_FIELDS] as const;
  for (const char of keys.map((key) => recipe[key]).join('\n')) {
    hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193) >>> 0;
  }
  return `${recipe.species}-${hash.toString(36).padStart(7, '0')}`;
}

const WEARING: Record<PetRecipe['accessory'], string> = {
  none: '',
  collar: '목걸이를 한 ',
  bell: '방울을 단 ',
  scarf: '스카프를 두른 ',
  bow: '리본을 단 ',
  glasses: '안경을 쓴 ',
};

export function describe(recipe: PetRecipe): string {
  const pattern = recipe.pattern === 'solid' ? '' : `${labelOf(recipe, 'pattern')} `;
  return `${WEARING[recipe.accessory]}${pattern}${labelOf(recipe, 'species')}`;
}
