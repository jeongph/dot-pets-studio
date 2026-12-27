import { useState } from 'react';
import type { PackedPet } from '../src/maker/pack.ts';
import { installPrompt } from '../src/maker/prompt.ts';
import { CopyText, Modal } from './Modal.tsx';

type Way = 'mac' | 'windows' | 'ask';

const WAYS: ReadonlyArray<{ id: Way; label: string }> = [
  { id: 'mac', label: '직접 넣기(Mac)' },
  { id: 'windows', label: '직접 넣기(Windows, 시험 중)' },
  { id: 'ask', label: '앱에 부탁하기(시험 중)' },
];

/** 지금 쓰는 컴퓨터에 맞는 방법을 먼저 보여 준다. 휴대폰처럼 알 수 없으면 앱에서 확인한 Mac의 방법을 보여 준다. */
const firstWay = (): Way => (navigator.userAgent.includes('Windows') ? 'windows' : 'mac');

interface Props {
  pet: PackedPet;
  name: string;
  /** 휴대폰처럼 좁은 화면이면 컴퓨터로 옮기는 방법도 알린다. */
  small: boolean;
  onSave: () => void;
  onClose: () => void;
}

/** 폴더를 옮기는 단계. 이미 있는 펫을 바꾸지 않게 한다. */
function MoveFolder({ id }: { id: string }) {
  return (
    <li>
      <h3>
        <code>{id}</code> 폴더를 <code>pets</code> 안으로 옮기세요
      </h3>
      <p>같은 이름의 폴더가 있다고 나오면 바꾸지 말고 취소하세요. 이미 넣어 둔 펫입니다.</p>
    </li>
  );
}

export function InstallDialog({ pet, name, small, onSave, onClose }: Props) {
  const [way, setWay] = useState<Way>(firstWay);
  return (
    <Modal title={`${name}, 앱에 데려가기`} onClose={onClose}>
      <p>
        <code>{pet.fileName}</code>을 내려받았어요. 받아지지 않았다면{' '}
        <button type="button" className="link" onClick={onSave}>
          다시 받기
        </button>
        를 눌러 주세요. 이제 ChatGPT 데스크톱 앱에 넣을 방법을 고르세요.
      </p>
      {small && (
        <p className="notice">
          펫은 컴퓨터에서 쓰는 앱에 넣습니다. 휴대폰이라면 받은 파일을 컴퓨터로 옮기거나, 이 페이지의 주소를 컴퓨터로 보내 다시 받으세요. 주소에 만든 모습이 담겨 있어요.
        </p>
      )}
      <div className="tabs" role="group" aria-label="넣는 방법">
        {WAYS.map(({ id, label }) => (
          <button type="button" key={id} aria-pressed={way === id} onClick={() => setWay(id)}>
            {label}
          </button>
        ))}
      </div>
      <ol className="steps">
        {way === 'ask' && (
          <li>
            <h3>데스크톱 앱의 새 채팅에 이 문장을 보내세요</h3>
            <CopyText text={installPrompt(pet)} label="문장 복사" />
            <p>앱이 폴더에 파일을 넣어도 되는지 물으면 허락해 주세요. 잘 안 되면 직접 넣기를 써 주세요.</p>
          </li>
        )}
        {way === 'mac' && (
          <>
            <li>
              <h3>받은 파일을 두 번 눌러 압축을 푸세요</h3>
              <p>
                <code>{pet.id}</code> 폴더가 생깁니다. 받자마자 폴더로 풀려 있다면 그대로 쓰면 됩니다.
              </p>
            </li>
            <li>
              <h3>Finder에서 Shift + Command + G를 누르세요</h3>
              <CopyText text="~/.codex" label="주소 복사" />
              <p>
                주소를 붙여 넣고 Return을 누른 뒤 <code>pets</code> 폴더를 여세요. 없으면 새로 만드세요. 붙여 넣은 주소로 이동하지 않으면 앱에 부탁하기를 써 주세요.
              </p>
            </li>
            <MoveFolder id={pet.id} />
          </>
        )}
        {way === 'windows' && (
          <>
            <li>
              <h3>받은 파일을 오른쪽 단추로 눌러 압축을 푸세요</h3>
              <p>
                <code>pet.json</code>이 바로 들어 있는 <code>{pet.id}</code> 폴더를 찾으세요.
              </p>
            </li>
            <li>
              <h3>파일 탐색기의 주소창에 붙여 넣으세요</h3>
              <CopyText text="%USERPROFILE%\.codex" label="주소 복사" />
              <p>아직 Windows에서 확인하지 못한 위치입니다. 폴더가 열리지 않으면 앱에 부탁하기를 써 주세요.</p>
              <p>
                Enter를 누른 뒤 <code>pets</code> 폴더를 여세요. 없으면 새로 만드세요.
              </p>
            </li>
            <MoveFolder id={pet.id} />
          </>
        )}
        <li>
          <h3>앱에서 펫을 고르세요</h3>
          <p>Settings &gt; Pets에서 새로 고침 아이콘(Refresh)을 누르고 목록에서 ‘{name}’ 펫을 고르세요.</p>
          <p>
            펫이 화면에 보이지 않으면 채팅창에 <code>/pet</code>을 입력하세요. 한 번 더 입력하면 숨겨집니다.
          </p>
        </li>
      </ol>
    </Modal>
  );
}
