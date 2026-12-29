import { useDeferredValue, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react';
import { asSpecies, looksOf, looksSame, shuffled, type Dressed } from '../src/maker/looks.ts';
import { packPet, type PackedPet } from '../src/maker/pack.ts';
import { DEFAULT_RECIPE, fromHash, MAX_NAME_LENGTH, readRecipe, toHash, type PetRecipe } from '../src/maker/recipe.ts';
import { StudioError } from '../src/studio/errors.ts';
import { AboutDialog } from './AboutDialog.tsx';
import { Controls } from './Controls.tsx';
import { Desk } from './Desk.tsx';
import { InstallDialog } from './InstallDialog.tsx';
import { loadCodec } from './webp-codec.ts';

/** styles.css의 좁은 화면 조건과 같아야 한다. 눕힌 휴대폰도 여기에 든다. */
const narrow = window.matchMedia('(max-width: 860px), (max-width: 1000px) and (max-height: 560px)');
const watchNarrow = (notify: () => void) => {
  narrow.addEventListener('change', notify);
  return () => narrow.removeEventListener('change', notify);
};

function save(pet: PackedPet): void {
  const url = URL.createObjectURL(new Blob([Uint8Array.from(pet.zip)], { type: 'application/zip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = pet.fileName;
  link.click();
  // 브라우저가 파일을 다 읽기 전에 지우지 않는다.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

type Making = { state: 'idle' } | { state: 'busy' } | { state: 'nameless' } | { state: 'failed'; message: string } | { state: 'done'; pet: PackedPet; name: string };

export function App() {
  const [recipe, setRecipe] = useState<PetRecipe>(() => fromHash(window.location.hash) ?? DEFAULT_RECIPE);
  const [notice, setNotice] = useState<string | null>(null);
  /** 되돌릴 펫. 끝에 있는 것이 바로 전이다. dragging은 끌어 고르는 중인 색 */
  const [past, setPast] = useState<ReadonlyArray<{ recipe: PetRecipe; dragging: string | null }>>([]);
  const nameRef = useRef<HTMLInputElement>(null);
  const shuffleRef = useRef<HTMLButtonElement>(null);
  const [making, setMaking] = useState<Making>({ state: 'idle' });
  const [about, setAbout] = useState(false);
  const small = useSyncExternalStore(watchNarrow, () => narrow.matches);
  // 색을 끌어 바꿀 때 작은 그림들이 무대를 늦추지 않게 한다.
  const deferred = useDeferredValue(recipe);

  // 새로 고쳐도 만들던 펫이 남는다.
  useEffect(() => window.history.replaceState(null, '', toHash(recipe)), [recipe]);

  /** 페이지를 열어 둔 채로 다른 펫의 주소를 넣거나 뒤로 가면, 브라우저가 페이지를 다시 열지 않고 주소만 바꾼다. */
  const openAddress = useEffectEvent((url: string) => {
    const next = fromHash(new URL(url).hash);
    if (!next) {
      window.history.replaceState(null, '', toHash(recipe));
      return;
    }
    setRecipe(next);
    setPast([]);
    setNotice(null);
    setMaking((now) => (now.state === 'nameless' ? { state: 'idle' } : now));
  });
  useEffect(() => {
    const listener = (event: HashChangeEvent) => openAddress(event.newURL);
    window.addEventListener('hashchange', listener);
    return () => window.removeEventListener('hashchange', listener);
  }, []);

  /** 지금 모습을 되돌릴 수 있게 남기고 바꾼다. 색을 끄는 동안에는 끌기 전의 모습만 남긴다. */
  const replace = (next: PetRecipe, text: string | null, dragging: string | null = null) => {
    setPast((items) => (dragging && items.at(-1)?.dragging === dragging ? items : [...items, { recipe, dragging }]));
    setRecipe(next);
    setNotice(text);
  };

  const wear = ({ recipe: next, label }: Dressed, more = '') => replace(next, `${label} 모습으로 바꿨어요.${more}`);

  const change = (part: Partial<PetRecipe>, dragging = false) => {
    const [field, value] = Object.entries(part)[0] as [keyof PetRecipe, string];
    // 이미 고른 것을 다시 눌러도 바뀌는 것이 없다.
    if (recipe[field] === value) return;
    const other = part.species && asSpecies(recipe, part.species);
    if (other) wear(other, ' 털색과 무늬도 여기에 맞췄어요.');
    // 직접 고치면 더는 안내에 적힌 모습이 아닐 수 있다.
    else replace({ ...recipe, ...part }, null, dragging ? field : null);
  };

  const surprise = () => {
    const next = shuffled(recipe);
    const { accessory, accessoryColor } = next.recipe;
    wear(next, looksSame(recipe, { ...recipe, accessory, accessoryColor }) ? '' : ' 소품도 바꿨어요.');
  };

  const wearLook = (label: string) => {
    const look = looksOf(recipe, recipe.species).find((item) => item.label === label);
    // 이미 입은 모습을 다시 눌러도 바뀌는 것이 없다.
    if (look && !looksSame(look.recipe, recipe)) wear(look);
  };

  const undo = () => {
    const last = past.at(-1);
    if (!last) return;
    // 이름은 모습이 아니므로 지금 적힌 것을 남긴다.
    setRecipe({ ...last.recipe, name: recipe.name });
    setPast(past.slice(0, -1));
    setNotice(null);
    // 더 되돌릴 것이 없으면 단추가 사라지므로 초점을 옮긴다.
    if (past.length === 1) shuffleRef.current?.focus({ preventScroll: true });
  };

  const make = async () => {
    if (making.state === 'busy') return;
    if (recipe.name.trim() === '') {
      setMaking({ state: 'nameless' });
      nameRef.current?.focus();
      return;
    }
    setMaking({ state: 'busy' });
    try {
      // 이름을 다듬어 주소에 남는 값과 파일에 드는 값을 같게 한다.
      const final = readRecipe(recipe)!;
      const pet = await packPet(final, await loadCodec());
      // 만드는 동안 고친 것은 그대로 둔다.
      setRecipe((now) => (now.name === recipe.name ? { ...now, name: final.name } : now));
      save(pet);
      setMaking({ state: 'done', pet, name: final.name });
    } catch (error) {
      // 화면에는 할 일을 알리고, 영어로 된 자세한 원인은 콘솔에 남긴다.
      console.error(error);
      setMaking({ state: 'failed', message: error instanceof StudioError ? error.message : '필요한 파일을 받지 못했을 수 있어요.' });
    }
  };

  return (
    <div className="page">
      <Desk recipe={recipe} width={small ? 144 : 240}>
        {/* 목록을 어디까지 내렸든 보이도록 무대에 둔다. */}
        <div className={past.length > 0 ? 'change on' : 'change'}>
          <p role="status">{notice}</p>
          {past.length > 0 && (
            <button type="button" onClick={undo}>
              되돌리기
            </button>
          )}
        </div>
      </Desk>
      <main>
        <header>
          <div className="brand">
            <p className="wordmark">Dot Pets</p>
            <button type="button" className="link" onClick={() => setAbout(true)}>
              이 페이지에 대해
            </button>
          </div>
          <h1>내 펫 만들기</h1>
          <p>우리 집 동물을 닮은 펫을 만들어 ChatGPT 데스크톱 앱에 띄워 보세요.</p>
          <p className="fine">OpenAI와 관계없이 개인이 만든 도구예요.</p>
          <div className="start">
            <button ref={shuffleRef} type="button" onClick={surprise}>
              아무거나 골라 보기
            </button>
          </div>
        </header>
        <Controls recipe={deferred} onChange={change} onLook={wearLook} />
        <footer>
          <label>
            이름
            <input
              ref={nameRef}
              type="text"
              value={recipe.name}
              maxLength={MAX_NAME_LENGTH}
              onChange={(event) => {
                setRecipe((value) => ({ ...value, name: event.target.value }));
                if (making.state === 'nameless') setMaking({ state: 'idle' });
              }}
            />
          </label>
          <button type="button" className="primary" aria-disabled={making.state === 'busy'} onClick={() => void make()}>
            {making.state === 'busy' ? '만드는 중이에요' : '내 펫 내려받기'}
          </button>
          {making.state === 'nameless' && <p role="alert">펫의 이름을 적어 주세요.</p>}
          {making.state === 'failed' && (
            <p role="alert">
              펫을 만들지 못했어요. {making.message} 인터넷 연결을 확인하고 페이지를 새로 고쳐 다시 해 보세요. 만들던 모습은 그대로 남습니다.{' '}
              <button type="button" className="link" onClick={() => window.location.reload()}>
                새로 고치기
              </button>
            </p>
          )}
        </footer>
      </main>
      {about && <AboutDialog onClose={() => setAbout(false)} />}
      {making.state === 'done' && (
        <InstallDialog pet={making.pet} name={making.name} small={small} onSave={() => save(making.pet)} onClose={() => setMaking({ state: 'idle' })} />
      )}
    </div>
  );
}
