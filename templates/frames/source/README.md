# 프레임 파일 이름

`frames/` 안에 투명 배경 PNG나 WebP를 아래 이름으로 넣는다. 크기는 192×208픽셀이다.
48×52픽셀처럼 작은 도트로 그렸다면 `character.json`의 `pixelScale`을 4로 바꾼다.

| 파일 | 내용 |
| --- | --- |
| `idle/0.png` ~ `idle/3.png` | 쉬기 |
| `running-right/0~3`, `running-left/0~3` | 오른쪽 달리기, 왼쪽 달리기 |
| `waving/0~3`, `jumping/0~3`, `failed/0~3` | 인사, 점프, 실패 |
| `waiting/0~3`, `running/0~3`, `review/0~3` | 입력 대기, 작업 중, 검토 |
| `up/0~3`, `down/0~3` | 위로, 아래로 이동 |
| `up-right/0~3`, `up-left/0~3`, `down-right/0~3`, `down-left/0~3` | 대각선 이동 |
| `gaze/000.png`, `gaze/022.5.png`, … `gaze/337.5.png` | 시선 16개. 위가 000이고 시계 방향으로 22.5도씩 커진다. |
| `neutral.png` | 중립 시선 |

빠진 프레임이 있어도 빌드는 된다. 비어 있는 칸은 `npm run pet validate <id>`가 좌표와 함께 알려 준다.
