import { Modal } from './Modal.tsx';

export function AboutDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="이 페이지에 대해" onClose={onClose}>
      <p>펫은 지금 보고 있는 브라우저 안에서 만들어집니다. 만든 펫과 이름을 다른 곳으로 보내지 않아요.</p>
      <p>개인이 만들어 공개한 도구입니다. OpenAI가 만들거나 보증하지 않으며, ChatGPT는 OpenAI의 상표입니다.</p>
      <ul className="links">
        <li>
          <a href="https://github.com/jeongph/dot-pets-studio" target="_blank" rel="noreferrer">
            소스 코드 보기
          </a>
        </li>
        {/* 라이선스 파일은 빌드할 때 만들어지므로 개발 서버에는 없다. */}
        {import.meta.env.PROD && (
          <li>
            <a href="./licenses.txt" target="_blank" rel="noreferrer">
              사용한 오픈 소스의 라이선스
            </a>
          </li>
        )}
      </ul>
    </Modal>
  );
}
