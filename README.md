# Dot Pets Studio

![고양이, 강아지, 토끼 도트 펫 다섯 마리가 차례로 인사하고, 뛰고, 고개를 기울이고, 노트북을 쓰고, 돋보기를 든다](media/pets.gif)

우리 집 동물을 닮은 도트 펫을 만들어 ChatGPT 데스크톱 앱에 띄우는 도구다. 설치하지 않고 브라우저에서 바로 만들 수 있다.

**내 펫 만들기**: https://jeongph.github.io/dot-pets-studio/

OpenAI가 만들거나 보증하는 도구가 아니다. ChatGPT와 Codex는 OpenAI의 상표다.

## 내 펫 만들기

1. 위의 페이지를 열고 고양이, 강아지, 토끼 가운데 하나를 고른다.
2. 턱시도, 시바, 롭이어처럼 닮은 모습을 고른 뒤 털색, 무늬, 귀, 꼬리, 소품을 바꾼다.
3. 이름을 적고 "내 펫 내려받기"를 누른다. 검사를 통과한 ZIP을 받는다.
4. Mac에서는 ZIP의 압축을 풀고, 나온 폴더를 `~/.codex/pets/` 안으로 옮긴다. `.codex`는 숨김 폴더라 Finder에서 Shift + Command + G를 누르고 `~/.codex`를 입력해야 열린다. `pets` 폴더가 없으면 새로 만든다. 같은 이름의 폴더가 있다고 나오면 이미 넣어 둔 펫이니 바꾸지 말고 취소한다.
5. ChatGPT 데스크톱 앱의 Settings > Pets에서 Refresh를 누르고 펫을 고른다. 펫이 보이지 않으면 채팅창에 `/pet`을 입력한다.

만드는 과정은 모두 브라우저 안에서 끝나고, 서버로 보내는 것은 없다. 만든 모습은 페이지 주소에 담기므로 주소를 저장해 두면 나중에 이어서 고칠 수 있다.

넣는 방법은 내려받은 뒤 화면에도 나온다. Mac의 ChatGPT 앱 26.1218.51550에서 동작을 확인했고, Windows에 넣는 방법은 아직 실제로 확인하지 않았다.

## 로컬 도구

직접 그린 캐릭터나 가져온 그림으로 펫을 만들 때는 이 저장소를 받아 쓴다. 펫(v3)을 만들고, 미리 보고, 검사해서 설치용 ZIP으로 내보낸다.
캐릭터는 `characters/` 아래 폴더 하나로 관리하고, 새 캐릭터를 추가할 때 공통 코드는 고치지 않는다.
API 키나 네트워크 연결 없이 동작한다(처음 `npm ci`로 의존성을 받을 때만 연결이 필요하다).

## 시작하기

Node.js 22.18 이상이 필요하다. TypeScript를 따로 변환하지 않고 Node가 바로 실행한다.

```bash
npm ci
npm run sample      # 샘플 "똑이"를 빌드하고 검사해 dist/ttoki-v3.zip을 만든다
npm run dev         # 미리보기: http://127.0.0.1:5188
npm run check       # 타입 검사와 자동 테스트. 웹 버전 화면은 설치된 Chrome으로 확인하고, 없으면 건너뛴다
```

5188번 포트를 이미 쓰고 있으면 `PORT=5190 npm run dev`처럼 바꾼다.

## 웹 버전(시제품)

"내 펫 만들기" 페이지의 코드는 `site/`와 `src/maker/`에 있다. 그림은 77칸을 모두 코드로 그린다.

```bash
npm run site        # http://127.0.0.1:5189
npm run site:build  # .vite/site에 정적 파일 만들기
```

`main`에 올라간 코드는 GitHub Actions가 검사한 뒤 GitHub Pages에 배포한다(`.github/workflows/pages.yml`).

받은 ZIP은 이 저장소의 도구로 만든 ZIP과 같은 구조다. `npm run pet -- import my-pet --from <받은 ZIP>`으로 가져와 이어서 다룰 수 있다. 화면의 안내 가운데 "앱에 부탁하기"와 Windows의 폴더 위치는 아직 실제로 확인하지 않았다.

고를 수 있는 값은 `src/maker/recipe.ts`에 있다. 값을 더하면 화면에 나온다. 동물마다 몸의 구조가 달라 그리는 코드는 `cat.ts`, `dog.ts`, `rabbit.ts`로 나뉘고, 털 무늬는 `coat.ts`, 자세는 `poses.ts`에 있다. 목록에 나오는 모습은 `looks.ts`에 있다.

이 문서 맨 위의 GIF도 같은 코드로 그린다. 그림을 고친 뒤 `npm run readme:gif`를 실행하면 `media/pets.gif`가 다시 만들어진다.

## 명령

`npm run pet <명령> <id>` 형식이다. `--name`처럼 `--`로 시작하는 옵션을 쓸 때는 `npm run pet -- <명령> <id> <옵션>`처럼 명령 앞에 `--`를 하나 넣는다. 빠뜨리면 npm이 옵션을 가져가므로, 실행하지 않고 멈춘다.

| 명령 | 하는 일 |
| --- | --- |
| `npm run pet list` | 캐릭터 목록과 상태 |
| `npm run pet -- new my-pet --name "내 펫"` | 그리기 템플릿으로 새 캐릭터 만들기 |
| `npm run pet -- new my-pet --template frames` | 프레임을 넣어 만드는 템플릿 |
| `npm run pet -- import my-pet --from <경로>` | ZIP, 펫 폴더, 프레임 폴더, 시트 파일 가져오기 |
| `npm run pet build my-pet` | 시트와 `pet.json` 만들기. 전체는 `npm run pet -- build --all` |
| `npm run pet validate my-pet` | 빌드한 결과물 자체 검사 |
| `npm run pet -- validate my-pet --zip` | 내보낸 ZIP 자체 검사 |
| `npm run pet pack my-pet` | 검사를 통과하면 `dist/my-pet-v3.zip` 만들기 |
| `npm run pet release my-pet` | build, validate, pack을 차례로 실행 |
| `npm run pet official my-pet` | 공식 hatch-pet 도구로 확인 |
| `npm run pet -- unpack my-pet --out <폴더>` | 시트를 프레임별 PNG로 나누기 |
| `npm run pet install my-pet` | ZIP의 펫을 이 컴퓨터에 설치 |

검사 결과를 다른 프로그램에서 읽으려면 `npm run --silent pet -- validate my-pet --json`을 쓴다. `--silent`가 없으면 npm이 찍는 머리글이 섞인다.

## 캐릭터 폴더

```text
characters/<id>/
├── character.json       이름, 설명, 제작 방식
├── references/          참고 이미지. 빌드에는 쓰지 않고, character.json의 references에 적어 두면 파일이 있는지 확인한다
├── draw.ts 또는 source/  그리기 코드, 또는 가져온 시트와 프레임
└── versions/v3/         규격 버전별 결과물: spritesheet.webp, pet.json, build.json. 다시 빌드하면 바뀐다
```

`character.json`의 `source`가 제작 방식을 정한다.

```jsonc
// 코드로 그리기. 48×52칸에 그리고 4배로 키운다.
{ "type": "draw", "entry": "draw.ts", "pixelScale": 4 }

// 완성된 시트 가져오기. 무손실 WebP는 바이트를 그대로 쓴다.
{ "type": "import", "format": "atlas", "path": "source/spritesheet.webp" }

// 투명 프레임 가져오기. 파일 이름 규칙은 templates/frames/source/README.md에 있다.
{ "type": "import", "format": "frames", "path": "source/frames", "pixelScale": 1 }
```

어느 방식이든 빌드한 뒤에는 같은 규격 정의(`src/spec`), 검사, 미리보기, 내보내기를 거친다.

새로 만든 캐릭터는 git에 올라가지 않는다. `.gitignore`가 `characters/`에서 샘플 `ttoki`만 남기고 제외한다. 올리려면 `.gitignore` 맨 아래에 `!/characters/<id>/`를 한 줄 더한다. `unpack`으로 푼 프레임도 올리지 않으려면 `--out dist/<폴더>`처럼 git에서 제외되는 `dist/` 아래에 푼다.

### 코드로 그리기

`draw.ts`는 한 번 부를 때 한 칸을 그리는 함수를 내보낸다. `cell.kind`가 `action`, `gaze`, `neutral` 가운데 무엇인지에 따라 그린다.
`ctx`는 표준 Canvas 2D이고, `pen`은 가장자리가 섞이지 않는 도트용 펜이다. `templates/draw/draw.ts`가 가장 짧은 완성 예시다.

### 공식 hatch-pet 결과 가져오기

앱의 Settings > Pets > Create pet으로 만든 펫 폴더를 그대로 넘긴다.

```bash
npm run pet -- import my-pet --from ~/.codex/pets/my-pet
```

## 미리보기

화면은 원본이 아니라 저장된 WebP를 다시 읽어 그린다. "내보낸 ZIP"을 고르면 ZIP 안의 WebP를 꺼내 보여 주므로 내보내는 과정에서 생긴 문제도 보인다.

- **시선**: 포인터를 따라 16방향을 보고, 점선 원 안에서는 중립 시선이 된다.
- **드래그**: 펫을 끌면 이동 방향에 맞는 8방향 동작이 재생된다. 화살표 키로도 옮길 수 있고 Esc로 돌아온다.
- **재생**: 정지, 프레임 단위 이동, 0.25~4배속. 프레임 띠의 폭은 실제 재생 시간에 비례한다.
- **전체 시트**: 칸을 누르면 해당 동작과 프레임으로 옮겨 간다. 검사에서 걸린 칸은 색으로 표시한다.

캐릭터 파일이나 결과물이 바뀌면 열어 둔 화면이 알아서 새로 고쳐진다.

## 검사

| 오류(내보내기를 막는다) | 확인할 점(막지 않는다) |
| --- | --- |
| 크기, 무손실 정지 WebP 여부, 알파 채널 | 그림이 칸 가장자리에 닿음 |
| 빠진 프레임, 빠지거나 잘못 놓인 중립 시선 | 같은 동작 안의 반복 프레임, 이웃한 시선이나 중립 시선과 같은 시선 |
| 미사용 칸의 픽셀, 배경이 남은 칸, 투명하지 않은 시트 모서리 | 모든 프레임이 똑같은 두 동작 |
| 투명 픽셀에 남은 색 | 쓰이지 않은 프레임 파일, 없는 참고 이미지 |
| `pet.json`의 항목, id, 버전, 시트 경로, 필요 없는 파일 | |

빌드한 뒤에 원본이나 결과물이 바뀌면 검사에는 확인할 점으로 나오지만, 다시 빌드할 때까지 ZIP을 만들지 않는다.

`npm run pet official`은 자체 검사와 별개로 `hatch-pet` 스킬의 `validate_atlas.py`, `package_pet.py`, `measure_direction_continuity.py`를 임시 폴더에서 실행한다. 앱 폴더에는 아무것도 쓰지 않는다. 스킬이나 Pillow가 있는 Python이 없으면 건너뛰고, 나머지 기능은 그대로 쓸 수 있다. 스킬은 먼저 `${CODEX_HOME:-$HOME/.codex}/skills/hatch-pet`에서, 없으면 macOS용 앱 안에서 찾는다. Python은 앱이 설치한 것을 먼저 쓰고, 없으면 `python3` 명령을 쓴다. 위치를 직접 정하려면 `HATCH_PET_DIR`과 `DOT_PETS_PYTHON`을 쓴다. 정해 준 곳에 도구가 없으면 다른 것을 대신 쓰지 않고 건너뛴다.

공식 QA에는 방향을 모르는 상태로 시선을 맞혀 보는 것처럼 눈으로 판정하는 단계도 있다. 이 명령은 그 단계를 대신하지 않는다.

## 설치

```bash
npm run pet install my-pet
```

`${CODEX_HOME:-$HOME/.codex}/pets/my-pet/`에 설치한다. 같은 이름의 펫이 있으면 설치하지 않고 멈춘다. 빌드 결과(`versions/v3/`)가 있을 때는 ZIP이 지금 캐릭터 파일이나 빌드와 다른 이전 내용인지도 비교해, 다르면 멈춘다. 새 버전을 나란히 설치하려면 `npm run pet -- install my-pet --as my-pet-2`를 쓴다. 설치한 뒤 앱의 Settings > Pets에서 Refresh를 누르고 고른다. 펫이 보이지 않으면 채팅창에 `/pet`을 입력한다.

## 규격과 근거

[공식 Pets 문서](https://learn.chatgpt.com/docs/pets)와 ChatGPT 데스크톱 앱 26.1218.51550에 든 `hatch-pet` 스킬을 기준으로 했다. 시트 배치는 스킬의 `codex-pet-contract.md`를 따르고, 나머지 값의 근거는 아래와 같다.

| 항목 | 적용한 값 | 근거 |
| --- | --- | --- |
| 재생 시간 | 쉬기 2010, 990, 1260, 2340ms 등 | `preview_pet.py`의 `ACTION_DURATIONS` |
| 이동 프레임 | 120ms | 같은 파일의 기본값 |
| 투명 픽셀의 색 | RGB가 0이 아니면 오류 | `validate_atlas.py` |
| 빈칸 판정 | 칠한 픽셀 50개 미만 | `validate_atlas.py` |
| 배경이 남은 칸 | 칸의 95% 초과 | `validate_atlas.py` |
| 시트의 네 모서리 | 완전히 투명해야 함 | `validate_atlas.py` |
| 미리보기의 작은 표시 폭 | 112px | `make_contact_sheet.py`의 `PET_SIZE` |

**미리보기의 움직임은 실제 앱과 다를 수 있다.** 드래그 방향을 정하는 거리(4px)와 각도(25도), 동작을 반복하는 횟수(세 번), 중립 시선이 나오는 범위(펫 폭의 17%)는 공개된 규격에 없는 미리보기 설정이다. 결과 파일에는 영향을 주지 않는다. 설치한 뒤의 모습은 앱에서 따로 확인한다.

**웹 업로드용과는 다르다.** ChatGPT 웹에 올리는 펫은 1536×1872픽셀 PNG나 WebP(20MiB 이하)다. 이 도구가 만드는 v3 시트(1536×3536)는 데스크톱 앱용이라 웹에 올릴 수 없다.

## 코드 구조

```text
src/spec/     규격, 재생 시간, 방향 계산. 화면과 서버가 함께 쓴다.
src/studio/   제작, 검사, ZIP, 설치, 공식 도구 확인, CLI, 로컬 API
src/web/      미리보기 화면(React)
src/maker/    웹 버전이 펫을 그리고 ZIP으로 묶는 코드. Node 전용 기능을 쓰지 않는다.
site/         웹 버전 화면(React)
scripts/      이 문서의 GIF를 만드는 코드
media/        이 문서에 넣은 그림
templates/    새 캐릭터 템플릿
tests/        자동 테스트
```

새 규격이 나오면 `src/spec/`에 정의를 추가해 `index.ts`에 등록한다. 새 제작 방식은 `src/studio/sources.ts`에 `FrameSource`를 하나 더 만든다.

## 출처와 라이선스

이 저장소의 코드, 문서, 샘플과 템플릿 캐릭터는 [MIT 라이선스](LICENSE)로 배포한다. 아래에 따로 적은 `hatch-pet` 스킬에서 가져온 부분과 Galmuri 글꼴은 각자의 라이선스를 따른다.

- `hatch-pet` 스킬은 Apache License 2.0으로 배포된다. 이 저장소에는 스킬의 파이썬 파일이 없고, `npm run pet official`이 컴퓨터에 설치된 것을 실행한다. 위 표의 값은 스킬의 문서와 스크립트에서 확인했다. 스킬에서 가져온 부분은 두 곳이다. `src/studio/install.ts`의 설치 절차는 `package_pet.py`를 TypeScript로 옮기고 고친 것이고, `.agents/skills/dot-pets/SKILL.md`의 연출 기준과 미리보기 확인 항목은 스킬 문서를 한국어로 요약한 것이다. 라이선스 전문은 `.agents/skills/dot-pets/LICENSE-hatch-pet.txt`에 있다.
- 화면 제목에 쓰는 글꼴 [Galmuri](https://github.com/quiple/galmuri)는 SIL Open Font License 1.1로 배포된다. 라이선스 전문은 `src/web/assets/galmuri/LICENSE.txt`에 있다.
- 웹 버전은 [jSquash](https://github.com/jamsinclair/jSquash)의 `@jsquash/webp`로 WebP를 만든다. Apache License 2.0으로 배포되고, 안에 든 libwebp는 BSD, Emscripten과 musl은 MIT 라이선스를 따른다. 저장소에는 넣지 않고 `npm ci`로 받는다. 패키지에 들어 있지 않은 Emscripten과 musl의 라이선스 원문은 `site/licenses/`에 있다. 웹 버전에 묶인 패키지와 글꼴의 라이선스 전문은 `npm run site:build`가 `licenses.txt`에 모으고, 화면의 "이 페이지에 대해"에서 열 수 있다.
- 샘플 캐릭터 "똑이"와 템플릿 캐릭터는 이 저장소의 코드로 그린 창작물이다.
