import { useMemo, useState } from 'react';
import { asSpecies, looksOf, looksSame } from '../src/maker/looks.ts';
import { v3, type CellSpec } from '../src/spec/index.ts';
import { CHOICES, COLORS, DEFAULT_RECIPE, labelOf, optionsFor, settle, usesColor, type ChoiceField, type ColorField, type PetRecipe } from '../src/maker/recipe.ts';
import { PetFrame } from './PetFrame.tsx';

interface Props {
  recipe: PetRecipe;
  /** 색을 끌어 고르는 동안에는 dragging이 true다. */
  onChange: (change: Partial<PetRecipe>, dragging?: boolean) => void;
}

interface LookProps {
  recipe: PetRecipe;
  /** 목록에서 고른 모습의 이름을 넘긴다. */
  onLook: (label: string) => void;
}

const NEUTRAL: CellSpec = v3.cells.find((cell) => cell.kind === 'neutral')!;
/** 꼬리는 옆에서 봐야 드러난다. */
const SIDE: CellSpec = v3.cells.find((cell) => cell.key === 'running-right/0')!;

type Row = 'looks' | { choice: ChoiceField; side?: true } | { color: ColorField };

const TABS: ReadonlyArray<{ id: string; label: string; rows: readonly Row[] }> = [
  { id: 'body', label: '동물', rows: [{ choice: 'species' }, 'looks'] },
  {
    id: 'fur',
    label: '털',
    rows: [
      { color: 'fur' },
      { choice: 'coat' },
      { choice: 'light' },
      { choice: 'socks' },
      { color: 'lightColor' },
    ],
  },
  { id: 'pattern', label: '무늬', rows: [{ choice: 'pattern' }, { color: 'patternColor' }] },
  { id: 'shape', label: '몸', rows: [{ choice: 'build' }, { choice: 'ears' }, { choice: 'tail', side: true }] },
  { id: 'face', label: '눈과 코', rows: [{ color: 'eyes' }, { choice: 'nose' }] },
  { id: 'item', label: '소품', rows: [{ choice: 'accessory' }, { color: 'accessoryColor' }] },
];

export function Controls({ recipe, onChange, onLook }: Props & LookProps) {
  const [tab, setTab] = useState(TABS[0]!.id);
  const { rows } = TABS.find((item) => item.id === tab)!;
  return (
    <div className="controls">
      <div className="tabs" role="group" aria-label="바꿀 곳">
        {TABS.map(({ id, label }) => (
          <button type="button" key={id} aria-pressed={id === tab} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {/* 탭을 바꾸면 새로 만들어, 긴 목록을 내려 둔 자리가 다음 탭에 남지 않게 한다. */}
      <div key={tab} className="rows">
        {rows.map((row) => {
          if (row === 'looks') return <LookRow key={row} recipe={recipe} onLook={onLook} />;
          if ('choice' in row) {
            return <ChoiceRow key={row.choice} field={row.choice} cell={row.side ? SIDE : NEUTRAL} recipe={recipe} onChange={onChange} />;
          }
          return usesColor(recipe, row.color) ? <ColorRow key={row.color} field={row.color} recipe={recipe} onChange={onChange} /> : null;
        })}
      </div>
    </div>
  );
}

/** 닮은 모습을 골라 한꺼번에 입힌다. 세부는 다른 탭에서 고친다. */
function LookRow({ recipe, onLook }: LookProps) {
  const { species, accessory, accessoryColor } = recipe;
  // 이름은 그림에 나오지 않는다. 이름을 적는 동안 목록을 다시 그리지 않게 뺀다.
  const looks = useMemo(() => looksOf({ ...DEFAULT_RECIPE, accessory, accessoryColor }, species), [species, accessory, accessoryColor]);
  return (
    <fieldset>
      <legend>우리 집 {labelOf(recipe, 'species')}와 가장 닮은 모습</legend>
      <div className="tiles">
        {looks.map((look) => (
          <button type="button" key={look.label} className="tile" aria-pressed={looksSame(look.recipe, recipe)} onClick={() => onLook(look.label)}>
            <PetFrame recipe={look.recipe} cell={NEUTRAL} width={72} />
            {look.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function ChoiceRow({ field, cell, recipe, onChange }: Props & { field: ChoiceField; cell: CellSpec }) {
  const { label } = CHOICES[field];
  const chosen = settle(recipe)[field];
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="tiles">
        {optionsFor(recipe.species, field).map((option) => (
          <button
            type="button"
            key={option.value}
            className="tile"
            aria-pressed={chosen === option.value}
            onClick={() => onChange({ [field]: option.value })}
          >
            <Preview recipe={recipe} field={field} value={option.value} cell={cell} />
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** 지금 펫에 이 값을 입힌 모습. 고르기 전에 결과를 보여 준다. */
function Preview({ recipe, field, value, cell }: { recipe: PetRecipe; field: ChoiceField; value: string; cell: CellSpec }) {
  const dressed = useMemo(() => {
    const other = field === 'species' ? asSpecies(recipe, value as PetRecipe['species']) : null;
    return other?.recipe ?? settle({ ...recipe, [field]: value });
  }, [recipe, field, value]);
  return <PetFrame recipe={dressed} cell={cell} width={72} />;
}

function ColorRow({ field, recipe, onChange }: Props & { field: ColorField }) {
  const { label, swatches } = COLORS[field];
  const current = recipe[field];
  const custom = !swatches.some(({ color }) => color === current);
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="swatches">
        {swatches.map(({ color, label: name }) => (
          <button
            type="button"
            key={color}
            className="swatch"
            style={{ background: color }}
            aria-label={`${label}: ${name}`}
            title={name}
            aria-pressed={color === current}
            onClick={() => onChange({ [field]: color })}
          />
        ))}
        <label className={custom ? 'custom on' : 'custom'}>
          <input type="color" value={current} aria-label={`${label} 직접 고르기`} onChange={(event) => onChange({ [field]: event.target.value }, true)} />
          직접 고르기
        </label>
      </div>
    </fieldset>
  );
}
