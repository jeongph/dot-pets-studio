import type { SKRSContext2D } from '@napi-rs/canvas';
import type { ActionId, CellSpec } from '../spec/index.ts';
import type { PixelPen } from './pixel-pen.ts';

/** 캐릭터의 그리기 코드가 받는 값. 한 번 부를 때 한 칸만 그린다. */
export interface DrawInput {
  /** 표준 Canvas 2D 컨텍스트. 부드러운 그림을 그릴 때 쓴다. */
  ctx: SKRSContext2D;
  /** 가장자리가 또렷한 도트용 펜 */
  pen: PixelPen;
  /** 그리는 판의 크기. 셀 크기를 pixelScale로 나눈 값이다. */
  width: number;
  height: number;
  /** 그릴 칸. kind로 동작, 시선, 중립 시선을 가른다. */
  cell: CellSpec<ActionId>;
}

export type DrawCharacter = (input: DrawInput) => void | Promise<void>;
