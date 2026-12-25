---
name: dot-pets
description: Dot Pets Studio에서 데스크톱 펫(v3) 캐릭터를 추가하거나 고치고 빌드, 검사, ZIP 내보내기, 설치까지 진행한다. "새 펫 만들어 줘", "캐릭터 추가", "펫 동작 수정", "펫 내보내기" 같은 요청에 쓴다.
---

# Dot Pets 캐릭터 제작

캐릭터를 추가하거나 고칠 때는 `characters/<id>/`만 바꾼다. `src/`를 고쳐야 할 것 같으면 캐릭터 문제가 아니라 도구 문제이므로 사용자에게 먼저 알린다.

## 1. 준비

```bash
npm ci                  # node_modules가 없을 때만
npm run pet list        # 이미 있는 캐릭터 확인
```

id는 영문 소문자, 숫자, 하이픈으로 짓는다. 같은 id가 있으면 덮어쓰지 말고 다른 이름을 쓴다.

## 2. 제작 방식 고르기

| 상황 | 방법 |
| --- | --- |
| 도트나 도형으로 직접 그린다 | `npm run pet -- new <id> --name "이름" --description "설명"` |
| 투명 PNG, WebP 프레임이 있다 | `npm run pet -- import <id> --from <폴더>`, 48×52처럼 작으면 `--pixel-scale 4` |
| 빈 폴더에 프레임을 채워 간다 | `npm run pet -- new <id> --template frames` |
| hatch-pet으로 만든 펫이나 ZIP, 시트가 있다 | `npm run pet -- import <id> --from <펫 폴더, ZIP, WebP>` |

이미지 생성이 필요하면 앱의 `hatch-pet` 스킬 절차를 따른다. 이 도구는 이미지를 생성하지 않는다.
다른 캐릭터나 상표를 따라 그리지 않는다.

## 3. 코드로 그릴 때

- `templates/draw/draw.ts`는 짧은 예시, `characters/ttoki/draw.ts`는 머리를 구로 보고 16방향을 계산하는 예시다.
- 함수는 한 칸씩 불린다. `cell.kind`는 `action`(`cell.action`, `cell.frame`), `gaze`(`cell.degrees`), `neutral`이다.
- `draw.ts`에서 프로젝트 코드는 `import type`으로만 가져온다. 필요한 기능은 `ctx`와 `pen`으로 받는다.
- 판 크기는 192×208을 `pixelScale`로 나눈 값이다. 가장자리에서 한 칸 이상 띄운다.

연출 기준(`hatch-pet` 스킬의 `SKILL.md`, `animation-rows.md`, `qa-rubric.md`를 한국어로 요약했다. Apache License 2.0, 전문은 `LICENSE-hatch-pet.txt`):

- 쉬기: 숨쉬기나 눈 깜빡임 정도로 조용하게. 네 프레임이 조금씩은 달라야 한다. 첫 프레임은 정지 화면으로도 쓰인다.
- 작업 중(`running`): 달리기가 아니라 일하는 모습이다. 입력 대기는 답을 기다리는 모습, 검토는 들여다보는 모습으로 셋을 확실히 가른다.
- 점프: 마지막 프레임이 쉬기 첫 프레임과 자연스럽게 이어져야 한다.
- 시선: 0도가 화면 위, 시계 방향으로 22.5도씩. 발은 고정하고 머리와 눈으로 방향을 보인다. 위, 오른쪽, 아래, 왼쪽은 한눈에 구분돼야 한다.
- 떠다니는 기호, 그림자, 속도선, 글자는 넣지 않는다.

## 4. 빌드와 확인

```bash
npm run pet build <id>
npm run pet validate <id>       # 오류는 모두 고친다. "확인"은 그림을 보고 판단한다.
npm run dev                     # http://127.0.0.1:5188, 이미 떠 있으면 새로 띄우지 않는다
```

미리보기에서 볼 것(위 연출 기준과 같은 `hatch-pet` 스킬 문서를 참고했다):

1. 작은 크기(112px)에서 동작이 구분되는지. 특히 작업 중, 입력 대기, 검토
2. 시선 16방향이 순서대로 돌고 몸이 튀지 않는지
3. 8방향으로 끌 때 머리나 앞쪽 끝이 이동 방향을 향하는지
4. 밝은 배경과 어두운 배경에서 윤곽이 보이는지

## 5. 내보내기

```bash
npm run pet pack <id>           # dist/<id>-v3.zip
npm run pet official <id>       # 공식 도구 확인. 도구가 없으면 건너뛴다.
```

자체 검사와 공식 도구 확인은 서로를 대신하지 않는다. 앱에서의 실제 모습은 설치한 뒤 따로 확인한다.

## 6. 설치

사용자의 앱 폴더에 파일을 쓰므로 설치를 요청받았을 때만 실행한다. 이미 있는 펫은 덮어쓰지 않는다.

```bash
npm run pet install <id>
npm run pet -- install <id> --as <새 id>        # 이미 있을 때
npm run pet -- install <id> --codex-home <임시 폴더>   # 시험할 때
```

설치한 뒤 앱의 Settings > Pets에서 Refresh를 누르고 고르도록 안내한다.

## 도구 자체를 고쳤을 때

`npm run check`로 타입 검사와 테스트를 돌린다. 앱이 업데이트돼 규격이 달라졌는지 의심되면 앱의 `hatch-pet/references/codex-pet-contract.md`를 다시 읽고 `src/spec/v3.ts`와 비교한다.
