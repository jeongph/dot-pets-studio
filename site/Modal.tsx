import { useEffect, useRef, useState, type ReactNode } from 'react';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function Modal({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      dialog?.close();
      // 키보드로 쓰던 사람이 처음부터 다시 찾아가지 않게 창을 연 단추로 돌려보낸다.
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // 창 바깥의 어두운 곳을 눌러도 닫는다. 누르는 순간 닫으면 뒤에 있는 단추가 이어서 눌리므로 뗄 때 닫는다.
      // 글을 끌어 고르다가 바깥에서 뗀 것은 바깥을 누른 것으로 치지 않는다.
      onPointerDown={(event) => {
        pressedOutside.current = event.target === ref.current;
      }}
      onClick={(event) => pressedOutside.current && event.target === ref.current && onClose()}
    >
      <div className="modal">
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" onClick={onClose}>
            닫기
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** 문장을 보여 주고 복사한다. 복사가 막힌 브라우저에서는 직접 고를 수 있게 선택해 준다. */
export function CopyText({ text, label }: { text: string; label: string }) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [state, setState] = useState<'idle' | 'copied' | 'blocked'>('idle');
  useEffect(() => {
    if (state !== 'copied') return;
    const timer = setTimeout(() => setState('idle'), 2500);
    return () => clearTimeout(timer);
  }, [state]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      area.current?.focus();
      area.current?.select();
      setState('blocked');
    }
  };
  return (
    <div className="copy">
      <textarea ref={area} readOnly value={text} rows={text.includes('\n') ? 4 : 1} aria-label="복사할 글" />
      <button type="button" className="strong" onClick={() => void copy()}>
        {state === 'copied' ? '복사했어요' : label}
      </button>
      {state === 'blocked' && <p role="alert">브라우저가 복사를 막았어요. 선택된 글을 직접 복사해 주세요.</p>}
    </div>
  );
}
