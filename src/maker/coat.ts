import { blend, brightness, furTone, outlineOf } from './color.ts';
import type { PetRecipe } from './recipe.ts';

/** 몸을 보는 쪽. 옆이 들어간 것은 모두 오른쪽을 보고 선 모습이라, 정면에서 볼 때 왼쪽에 있는 옆구리가 보인다. */
export type BodyView = 'front' | 'side' | 'back' | 'front-side' | 'back-side';

const inside = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
const band = (at: number, width: number) => Math.floor((at + 60) / width) % 2 === 0;

/** 삼색이의 두 번째 얼룩. 무늬 색이 어두우면 주황, 밝으면 검정이다. */
const secondMark = (mark: string) => (brightness(mark) < 0.4 ? '#e8923f' : '#3b3844');

const HEAD_SPOTS = [[-8, -5, 1.7], [5, -6.5, 1.9], [-1, -8, 1.3], [10, 0.5, 1.5], [-10.5, 2.5, 1.4], [15, -4, 1.8], [-15, -3, 1.6]] as const;
const BODY_SPOTS = [[-9, -3, 1.9], [-3.5, 0.5, 1.5], [1.5, -4, 1.7], [7, 1, 1.8], [-7, 4.5, 1.6], [10.5, -4, 1.3], [-12, 1.5, 1.3], [3.5, 5, 1.4], [-4.5, -6.5, 1.5], [5.5, -7, 1.5]] as const;

/**
 * 펫 한 마리의 털. 부위와 위치를 받아 그 자리의 색을 돌려준다.
 * 얼굴 좌표는 정면에서 본 얼굴 가운데가 [0, 0]이다. 옆이나 뒤에서 볼 때도 같은 좌표로 바꿔서 묻기 때문에
 * 고개를 돌려도 얼룩이 제자리에 있다.
 */
export class Coat {
  readonly fur: string;
  readonly mark: string;
  readonly second: string;
  readonly light: string;
  readonly line: string;
  readonly lightFace: boolean;
  readonly lightBelly: boolean;
  readonly #recipe: PetRecipe;
  /** 뒤집어 쓸 그림이면 -1. 가로 좌표에 곱하면 뒤집은 뒤의 좌우가 된다. */
  readonly sign: 1 | -1;

  /** 그림을 좌우로 뒤집어 쓸 때는 mirrored를 켜서 얼룩의 좌우를 지킨다. */
  constructor(recipe: PetRecipe, mirrored = false) {
    this.#recipe = recipe;
    this.sign = mirrored ? -1 : 1;
    this.fur = furTone(recipe.fur);
    this.mark = furTone(recipe.patternColor);
    this.second = recipe.pattern === 'calico' ? secondMark(this.mark) : this.mark;
    this.light = recipe.lightColor;
    this.line = outlineOf(this.fur);
    this.lightFace = recipe.light === 'face' || recipe.light === 'both';
    this.lightBelly = recipe.light === 'belly' || recipe.light === 'both';
  }

  /** 얼굴 무늬. 밝은 입가는 동물마다 모양이 달라 각자 따로 칠한다. */
  head(x: number, y: number, behind = false): string {
    const { pattern, species } = this.#recipe;
    const fx = x * this.sign;
    const far = Math.abs(x);
    switch (pattern) {
      case 'stripes':
        if (behind) return y < 1.5 && (far < 1 || (far > 2.7 && far < 4.7) || (far > 6.6 && far < 8.2 && y < -1)) ? this.mark : this.fur;
        if (y < -4.3 && (far < 1 || (far > 2.7 && far < 4.7 && y < -5.3))) return this.mark;
        if (far > 13) return band(y, 2.3) ? this.mark : this.fur;
        return far > 9.4 && ((y > -0.6 && y < 0.7) || (y > 2.4 && y < 3.7)) ? this.mark : this.fur;
      case 'patches':
      case 'calico':
        if (species === 'rabbit') return behind || far > 1.4 + Math.max(0, y + 7) * 0.42 ? this.mark : this.fur;
        // 흰 입가가 있는 강아지는 비글처럼 등에만 얼룩이 있다.
        if (species === 'dog') return !this.lightFace && inside(fx, y, 8.5, -2, 7.4, 7.6) ? this.mark : this.fur;
        if (inside(fx, y, 9.5, -7.5, 7.6, 6.6)) return this.mark;
        return inside(fx, y, -10.5, -6.6, 6.6, 6.2) ? this.second : this.fur;
      case 'half':
        return fx > 0 ? this.mark : this.fur;
      case 'points':
        // 진한 털은 콧등과 입가에만 둔다. 눈까지 덮으면 감은 눈이 털에 묻힌다. 밝은 입가를 고르면 그쪽이 앞선다.
        if (behind || this.lightFace) return this.fur;
        if (species === 'rabbit') return inside(x, y, 0, 3.4, 4.4, 3.6) ? this.mark : this.fur;
        return inside(x, y, 0, 6.2, 7, 4) || inside(x, y, 0, 3, 3.3, 5.6) ? this.mark : this.fur;
      case 'spots':
        return HEAD_SPOTS.some(([sx, sy, r]) => inside(fx, y, sx, sy, r, r)) ? this.mark : this.fur;
      default:
        return this.fur;
    }
  }

  /** side는 정면에서 볼 때 왼쪽이 -1이다. */
  ear(side: number): string {
    const { pattern, species, ears } = this.#recipe;
    const right = side * this.sign > 0;
    if (pattern === 'points') return this.mark;
    if (pattern === 'half') return right ? this.mark : this.fur;
    if (pattern === 'patches' || pattern === 'calico') {
      if (species === 'rabbit') return this.mark;
      if (species === 'cat') return right ? this.mark : this.second;
      if (!this.lightFace) return right ? this.mark : this.fur;
    }
    // 늘어진 귀는 얼굴 위에 겹치므로 조금 진해야 얼굴과 나뉜다.
    return ears === 'down' ? blend(this.fur, '#5a2c1c', brightness(this.fur) > 0.9 ? 0.1 : 0.2) : this.fur;
  }

  /** 정면과 뒤는 몸 가운데, 옆은 몸통 가운데가 [0, 0]이다. 옆에서는 x가 클수록 가슴 쪽이다. */
  body(x: number, y: number, view: BodyView): string {
    const { pattern, species } = this.#recipe;
    const fx = x * this.sign;
    const far = Math.abs(x);
    const flank = view !== 'front' && view !== 'back';
    if (this.lightBelly) {
      if (view === 'front' && (species === 'cat' ? inside(x, y, 0, -3, 5.4, 6) : inside(x, y, 0, -1, 5.4, 8.6))) return this.light;
      if (flank && (y > 4.2 || (view !== 'back-side' && inside(x, y, 12.5, 2.5, 5, 7)))) return this.light;
    }
    switch (pattern) {
      case 'stripes':
        if (flank) return y < 3 && band(x + y * 0.2, 2.4) ? this.mark : this.fur;
        if (view === 'back') return far < 0.9 || band(y - far * 0.3, 2.4) ? this.mark : this.fur;
        return far > 6 && band(y + far * 0.3, 2.2) ? this.mark : this.fur;
      case 'patches':
      case 'calico':
        if (species === 'rabbit') return view === 'back' || (flank ? x < 1 : far > 6.6 || y > 6) ? this.mark : this.fur;
        if (species === 'dog') return (flank ? y < 1 && x < 6.5 : view === 'back' ? y < 3 : far > 4.6 && y < 4) ? this.mark : this.fur;
        return this.#catPatch(fx, x, y, view);
      case 'half':
        // 비스듬히 보면 가슴이나 엉덩이 너머로 반대쪽 옆구리가 조금 보인다.
        if (flank) {
          const beyond = view === 'front-side' ? x > 8 : view === 'back-side' && x < -8;
          return beyond === this.sign > 0 ? this.mark : this.fur;
        }
        return (view === 'back' ? -fx : fx) > 0 ? this.mark : this.fur;
      case 'spots':
        // 비스듬히 선 몸은 가로를 늘려서 물으므로, 점이 홀쭉해지지 않게 되돌린다. 토끼는 조금만 늘린다.
        return BODY_SPOTS.some(([sx, sy, r]) => inside(view.endsWith('-side') ? fx / (species === 'rabbit' ? 1.2 : 1.7) : fx, y, sx, sy, r, r)) ? this.mark : this.fur;
      default:
        return this.fur;
    }
  }

  /**
   * 고양이의 몸 얼룩. 정면에서 볼 때 왼쪽 엉덩이는 무늬 색, 오른쪽 엉덩이는 두 번째 색이다.
   * 옆구리에는 반대 색이 하나씩 있다.
   */
  #catPatch(fx: number, x: number, y: number, view: BodyView): string {
    if (view === 'front') return inside(fx, y, -8.5, 3, 5, 5) ? this.mark : inside(fx, y, 8.5, 4.5, 5, 5) ? this.second : this.fur;
    if (view === 'back') return inside(fx, y, 7, 0, 5, 6) ? this.mark : inside(fx, y, -7, 1, 5, 6) ? this.second : this.fur;
    const [rump, flank] = this.sign > 0 ? [this.mark, this.second] : [this.second, this.mark];
    return inside(x, y, -7.5, -2.5, 6, 5.4) ? rump : inside(x, y, 4.5, 0.5, 4, 4) ? flank : this.fur;
  }

  /** up은 바닥에서 잰 높이다. */
  leg(side: number, up: number): string {
    const { pattern, socks } = this.#recipe;
    if (socks === 'yes' && up < 4.4) return this.light;
    if (pattern === 'points') return up < 5 ? this.mark : this.fur;
    if (pattern === 'stripes' && up > 6 && up < 7.6) return this.mark;
    if (pattern === 'half' && side * this.sign > 0) return this.mark;
    return this.fur;
  }

  /** along은 뿌리 0에서 끝 1까지 */
  tail(along: number): string {
    const { pattern, species, tail } = this.#recipe;
    if (pattern === 'points' || pattern === 'calico') return this.mark;
    if (pattern === 'patches' && species !== 'dog') return this.mark;
    if (pattern === 'stripes') return Math.floor(along * 9) % 2 === 1 ? this.mark : this.fur;
    if (pattern === 'half') return this.mark;
    if (species === 'dog' && this.lightBelly && tail !== 'short' && along > 0.66) return this.light;
    return this.fur;
  }
}
