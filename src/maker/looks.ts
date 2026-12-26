import { colorGap } from './color.ts';
import { CHOICE_FIELDS, CHOICES, COLOR_FIELDS, COLORS, usesColor, type PetRecipe } from './recipe.ts';

/** 털과 몸의 생김새. 이름과 소품은 들지 않는다. */
type Look = Omit<PetRecipe, 'name' | 'species' | 'accessory' | 'accessoryColor'>;

interface NamedLook extends Partial<Look> {
  label: string;
  fur: string;
}

/** 모습마다 다르게 적지 않은 값 */
const PLAIN: Record<PetRecipe['species'], Omit<Look, 'fur'>> = {
  cat: { pattern: 'solid', patternColor: '#5b4038', light: 'none', lightColor: '#ffffff', socks: 'no', coat: 'short', build: 'normal', ears: 'up', tail: 'long', eyes: '#e0a526', nose: 'pink' },
  dog: { pattern: 'solid', patternColor: '#5b4038', light: 'none', lightColor: '#ffffff', socks: 'no', coat: 'short', build: 'normal', ears: 'down', tail: 'long', eyes: '#4a2f27', nose: 'dark' },
  rabbit: { pattern: 'solid', patternColor: '#8a5a3c', light: 'none', lightColor: '#ffffff', socks: 'no', coat: 'short', build: 'normal', ears: 'up', tail: 'short', eyes: '#4a2f27', nose: 'pink' },
};

/** 실제로 흔한 털과 몸의 조합. 한꺼번에 바꿀 때 여기서만 고르므로 어색한 색과 무늬가 만나지 않는다. 이름은 한 동물 안에서 겹치지 않는다. */
const LOOKS: Record<PetRecipe['species'], readonly NamedLook[]> = {
  cat: [
    { label: '치즈 태비', fur: '#f0a04b', pattern: 'stripes', patternColor: '#c4621f', light: 'both', lightColor: '#fff1da', socks: 'yes', eyes: '#7fb23c' },
    { label: '고등어 태비', fur: '#8f94a8', pattern: 'stripes', patternColor: '#565a6e', light: 'both', socks: 'yes' },
    { label: '턱시도', fur: '#3a3846', light: 'both', socks: 'yes' },
    { label: '샴', fur: '#f0dfc4', pattern: 'points', build: 'slim', eyes: '#4b9be0' },
    { label: '삼색이', fur: '#ffffff', pattern: 'calico', patternColor: '#34323f' },
    { label: '젖소 무늬', fur: '#ffffff', pattern: 'patches', patternColor: '#34323f', eyes: '#7fb23c' },
    { label: '러시안 블루', fur: '#8f94a8', build: 'slim', eyes: '#7fb23c' },
    { label: '검은 고양이', fur: '#3a3846' },
    { label: '버미즈', fur: '#7a4a34' },
    { label: '흰 고양이', fur: '#ffffff', eyes: '#4b9be0' },
    { label: '스코티시 폴드', fur: '#b9bcc9', build: 'chubby', ears: 'down' },
    { label: '노르웨이 숲', fur: '#b98a62', pattern: 'stripes', patternColor: '#7a4a34', light: 'both', socks: 'yes', coat: 'long', tail: 'fluffy', eyes: '#7fb23c' },
    { label: '페르시안', fur: '#f5e3c8', build: 'chubby', coat: 'long', tail: 'fluffy' },
  ],
  dog: [
    { label: '시바', fur: '#dd9a55', light: 'both', lightColor: '#fff1da', socks: 'yes', ears: 'up', tail: 'curled' },
    { label: '진돗개', fur: '#ffffff', ears: 'up', tail: 'curled' },
    { label: '골든 리트리버', fur: '#e9b872', coat: 'long', tail: 'fluffy' },
    { label: '래브라도', fur: '#f5e3c8' },
    { label: '초코 래브라도', fur: '#7a4a34' },
    { label: '푸들', fur: '#c98a5e', build: 'slim', coat: 'curly', tail: 'short' },
    { label: '비숑', fur: '#ffffff', build: 'chubby', coat: 'curly', tail: 'fluffy' },
    { label: '비글', fur: '#c9824a', pattern: 'patches', patternColor: '#4a3a3c', light: 'both', socks: 'yes' },
    { label: '달마시안', fur: '#ffffff', pattern: 'spots', patternColor: '#34323f', build: 'slim' },
    { label: '웰시 코기', fur: '#e09a50', light: 'both', socks: 'yes', build: 'chubby', ears: 'up', tail: 'short' },
    { label: '허스키', fur: '#7d8296', light: 'both', socks: 'yes', ears: 'up', tail: 'fluffy', eyes: '#4b9be0' },
    { label: '퍼그', fur: '#ecd0a4', pattern: 'points', patternColor: '#4a3a3c', build: 'chubby', tail: 'curled' },
    { label: '말티즈', fur: '#ffffff', coat: 'long', tail: 'fluffy' },
    { label: '포메라니안', fur: '#e58a3a', light: 'belly', lightColor: '#fff1da', build: 'chubby', coat: 'long', ears: 'up', tail: 'fluffy' },
    { label: '보더 콜리', fur: '#3a3846', light: 'both', socks: 'yes', coat: 'long', tail: 'fluffy' },
  ],
  rabbit: [
    { label: '흰 토끼', fur: '#ffffff', eyes: '#c8405a' },
    { label: '갈색 더치', fur: '#ffffff', pattern: 'patches' },
    { label: '검은 더치', fur: '#ffffff', pattern: 'patches', patternColor: '#34323f' },
    { label: '회색 롭이어', fur: '#b9bcc9', light: 'both', build: 'chubby', ears: 'down' },
    { label: '크림 롭이어', fur: '#e9c79a', light: 'both', lightColor: '#fff1da', build: 'chubby', ears: 'down' },
    { label: '산토끼', fur: '#b98a62', light: 'both', lightColor: '#f7dcb4', tail: 'fluffy' },
    { label: '라이언헤드', fur: '#d9a066', coat: 'long', tail: 'fluffy' },
    { label: '히말라얀', fur: '#ffffff', pattern: 'points', patternColor: '#565a6e', eyes: '#c8405a' },
    { label: '하바나', fur: '#7a4a34' },
    { label: '검은 토끼', fur: '#3a3846' },
  ],
};

export interface Dressed {
  recipe: PetRecipe;
  /** 모습의 이름 */
  label: string;
}

/** 다른 모습을 입힌다. 이름과 소품은 그대로 둔다. */
function dress(recipe: PetRecipe, species: PetRecipe['species'], { label, ...look }: NamedLook): Dressed {
  return { recipe: { ...recipe, ...PLAIN[species], ...look, species }, label };
}

export const looksOf = (recipe: PetRecipe, species: PetRecipe['species']): Dressed[] => LOOKS[species].map((look) => dress(recipe, species, look));

/** 그림이 같은 펫인지. 이름과 그림에 나오지 않는 색은 견주지 않는다. */
export const looksSame = (a: PetRecipe, b: PetRecipe): boolean =>
  CHOICE_FIELDS.every((field) => a[field] === b[field]) && COLOR_FIELDS.every((field) => a[field] === b[field] || !usesColor(a, field));

/** 무늬가 다르면 털색이 이만큼 다른 것으로 친다. 샴처럼 얼굴과 발이 진한 무늬는 눈에 더 띄므로 크게 친다. */
function patternGap(a: PetRecipe['pattern'], b: PetRecipe['pattern']): number {
  if (a === b) return 0;
  return a === 'points' || b === 'points' ? 0.16 : 0.08;
}

const gapBetween = (a: PetRecipe, b: PetRecipe): number => colorGap(a.fur, b.fur) + patternGap(a.pattern, b.pattern);

/**
 * 동물을 바꾼다. 고양이의 줄무늬와 분홍 코를 강아지에게 그대로 옮기면 어색하므로,
 * 지금 털색과 무늬에 가장 가까운 모습으로 갈아입힌다.
 */
export function asSpecies(recipe: PetRecipe, species: PetRecipe['species']): Dressed | null {
  if (recipe.species === species) return null;
  return looksOf(recipe, species).reduce((best, next) => (gapBetween(recipe, next.recipe) < gapBetween(recipe, best.recipe) ? next : best));
}

const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]!;

/** 같은 동물의 다른 모습과 소품으로 바꾼다. 이름은 두고, 지금과 같은 털은 다시 고르지 않는다. */
export function shuffled(recipe: PetRecipe): Dressed {
  const { recipe: next, label } = pick(looksOf(recipe, recipe.species).filter((look) => gapBetween(look.recipe, recipe) > 0));
  return {
    label,
    recipe: {
      ...next,
      // 소품이 얼굴과 털을 가리지 않는 때가 더 많게 한다.
      accessory: Math.random() < 0.4 ? 'none' : pick(CHOICES.accessory.options).value,
      accessoryColor: pick(COLORS.accessoryColor.swatches).color,
    },
  };
}
