import type { PackedPet } from './pack.ts';

/** 데스크톱 앱에 설치를 부탁하는 문장 */
export function installPrompt({ id, fileName }: Pick<PackedPet, 'id' | 'fileName'>): string {
  return [
    `다운로드 폴더에 있는 ${fileName}은 ChatGPT 데스크톱 앱에서 쓰는 펫입니다. 이 컴퓨터에 설치해 주세요.`,
    '',
    `1. 압축을 풀면 ${id} 폴더가 나옵니다. 안에 pet.json과 spritesheet.webp가 있습니다. 압축이 이미 풀려 있으면 그 폴더를 쓰면 됩니다.`,
    `2. 그 폴더를 통째로 내 홈 폴더의 .codex/pets 안에 넣어 주세요. CODEX_HOME을 따로 정해 두었다면 그 안의 pets를 써 주세요.`,
    '3. pets 폴더가 없으면 만들어 주세요.',
    '4. 같은 이름의 폴더가 이미 있으면 덮어쓰지 말고 알려 주세요. 다른 펫과 파일은 건드리지 마세요.',
    '',
    '끝나면 폴더가 놓인 위치를 알려 주세요.',
  ].join('\n');
}
