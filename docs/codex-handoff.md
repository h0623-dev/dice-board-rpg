# 인수인계 — Claude → Codex (2026-12-15)

2026-12-08부터 Claude(Claude Code)가 맡아 온 기획·게임 코드·테스트·배포를, 2026-12-15부터 **Codex가 이어서 개발**합니다.
이 문서 하나만 읽고 바로 이어서 일할 수 있도록, 지켜야 할 규칙·지금 상태·작업 방법·남은 일을 빠짐없이 적었습니다.

**읽는 순서:** 이 문서 (끝까지) → `CLAUDE.md` (규칙 원문) → `docs/game-design.md` (기획서, 21절까지) → `docs/online-server.md` → `docs/reference-analysis.md` 2-2절 → 필요할 때 `art/STYLE_GUIDE.md`, `AGENTS.md` 아트 절차.

> `CLAUDE.md`와 `docs/handoff.md`는 Claude용으로 쓴 문서지만 **규칙과 사용자 지시는 Codex에게도 그대로 적용**됩니다. 「Claude」를 「Codex(나)」로 읽으면 됩니다. 단, 「Claude는 그림을 그리지 않는다」는 Claude에게만 해당합니다. Codex는 코드와 그림을 모두 맡습니다.

---

## 1. 절대 규칙 (사용자 지시 — 어기면 안 됨)

1. **사용자에게 보이는 모든 글은 한국어로만 씁니다. 영어 단어·약어도 섞지 않습니다.** (2026-12-10 지시, 12-11·12-15 다시 확인)
   - 답변, 작업 중 짧은 알림, 할 일 목록, 마무리 요약, 명령 설명, 질문 모두 해당합니다.
   - 바꿔 쓰는 예: Pages → 공개 사이트, CI → 자동 검사, PR → 합치기 요청, branch → 가지(작업 가지), deploy → 배포, commit → 커밋(이미 굳은 말), test → 시험.
   - 예외는 코드, 파일 경로, 명령어, 주소 자체뿐입니다. 화면에 실제로 찍힌 글자(예: 「VS」)를 가리킬 때만 따옴표로 씁니다.
   - Claude도 여러 번 영어를 섞었다가 「한국어로만 대화하는 절대규칙 잊지마」라고 지적받았습니다.
2. **표준 레퍼런스는 「주사위의 잔영 : 포립」** (2001년 소프트맥스, 4LEAF 서비스 원작).
   - 팬 리메이크 영상과 2018년 카카오판은 원작 자료가 없는 부분만 보조로 참고합니다. 원작과 다르면 원작을 따릅니다.
   - 어느 자료를 따랐는지 `docs/reference-analysis.md`에 적습니다.
3. **규칙과 수치는 원작 그대로.** 원작에서 임의로 벗어나지 않습니다.
   - 자료가 없어 새로 정한 규칙·기능은 기획서에 **[제안]** 으로 표시합니다. 이미 정한 [제안]을 바꿀 때는 사용자 확인을 받습니다.
   - 제목, 캐릭터, 세계관 고유명사, 아이템 이름, 그림, 음악, 화면 모양, 맵 배치는 원작을 그대로 옮기지 않습니다 (화면의 정보 배치 순서는 참고 가능).
4. **공개 저장소입니다.** 비밀 값(API 키·토큰), 실명, 개인 이메일, 사용자 이름이 들어간 로컬 경로를 커밋하지 않습니다.
   - `.env*`, `.claude/settings.local.json`은 커밋하지 않습니다 (`.gitignore`에 있음).
   - 비밀 값은 사용자가 직접 입력합니다. 대신 입력하거나 문서에 적거나 화면에 출력하지 않습니다.
   - `tests/public-repo.test.ts`가 내 컴퓨터 경로가 들어갔는지 검사합니다.
5. **공개 배포(`main`에 올리기)는 사용자가 「배포해줘」라고 할 때만** 합니다 (사용자 결정 2026-12-14 「main 배포하는건 패치를 최대한 많이 하고 한번에」). 평소 작업은 모두 작업 가지 `main-1ol1pj`에 올립니다. 자세한 절차는 5절.
6. **돈이 드는 도구는 쓰기 전에 개수와 예상 비용을 알립니다** (예: Tripo 3D 모델 1개 약 0.30달러 — 지금은 보류).

## 2. 사용자 성향과 지금까지의 작업 방식

- **원작과 똑같은 플레이를 원합니다.** 처음(2026-12-09) 낸 창작 기획안 5종은 「너무 이상하다, 대충 하지 마라」로 거절됐고, 그 뒤 원작을 조사해 기획서를 다시 썼습니다.
- **결과는 실제 화면으로 확인하고 보여 줍니다.** 화면을 바꾸면 직접 실행해 사진으로 확인합니다. 확인하지 못한 것은 못 했다고 솔직히 말합니다.
- **캐릭터 그림은 애니메이션·만화풍** (셀 채색, 큰 눈, 6~7등신, 수집형 게임 캐릭터 품질). 기준은 `art/STYLE_GUIDE.md` 2절.
- 짧게 답하는 편입니다 (「네」「6번으로 해줘」「배포해줘」). 질문은 꼭 필요할 때만, 고르기 쉽게 짧게 묻습니다.
- GitHub 계정: `h0623-dev`.
- **자주 쓰는 지시와 하던 대로의 대응**
  - 「계속 다른 기능도 업데이트해줘」: 사용자에게 묻지 않고 **스스로 다음 기능을 골라** 만듭니다. 한 번에 1~2개. 순서는 아래와 같습니다.
    1. 만들기
    2. 시험 더하기
    3. 화면으로 확인하기
    4. 기획서·문서에 [제안]과 날짜를 적기
    5. 검사하기 (5-2절)
    6. 작업 가지에 커밋·올리기
    7. 한국어로 보고하기: 무엇을 했는지, 어떻게 쓰는지, 확인한 것, 확인 못 한 것, 정해 주실 것. 끝에 「공개 사이트에 올리려면 「배포해줘」라고 해 주세요」.
  - 「배포해줘」: 5-3절 절차로 `main`에 올리고, 자동 검사·공개 사이트·온라인 서버 결과를 확인한 뒤 짧게 보고합니다. 결과 보고에는 주소 https://h0623-dev.github.io/dice-board-rpg/ 를 붙였습니다.
  - 이름·아이콘처럼 사용자가 고를 일은 시안을 여러 개(예: 10개) 보여 주고 고르게 했습니다.

## 3. 프로젝트 한눈에

- **게임 이름: 「굴려라 기사단」** (사용자 결정 2026-12-15), 부제 「등불 전쟁 연대기」. 예전 가제 「다이스 소환사」, 저장소·패키지 이름은 `dice-board-rpg`.
- 웹 기반 2~6인 주사위 보드게임: 개인전, 팀전 2:2·3:3. 원작은 2~8인.
- 테마: A안 「등불 전쟁 연대기」 (기획서 2·4·12·13·18절).
- 화면: **휴대폰 세로 기준.**
  - 게임 너비 720, 높이 1280~1600, `Scale.FIT`. 자세한 값은 `src/game/layout.ts`.
  - 단추 높이 48px 이상, 글자 17px 이상. 마우스 올리기에 기대지 않고 누르기로 동작합니다.
- 기술: TypeScript + Vite 6 + Phaser 3, Node 22 (자동 검사 기준), Vitest.
  - 규칙 엔진 `src/rules/`는 순수 TS입니다. Phaser·DOM import 금지, 시드 고정 난수.
  - 온라인 서버: 클라우드플레어 작업자 + 지속 객체.
- 공개 사이트: https://h0623-dev.github.io/dice-board-rpg/ (GitHub Pages, `main`에 올리면 자동 배포)
- 온라인 서버: https://dice-board-rpg.road-haven-h0623-dev-13c8f055.workers.dev (`src/game/net.ts`의 `PUBLIC_SERVER`)
  - 같은 클라우드플레어 계정에 사용자의 다른 게임(ROAD-HAVEN)이 있지만 서로 상관없습니다.

### 3-1. 지금 상태 (2026-12-15 인수인계 시점)

- 마지막 커밋: `e6931c4` (새 칭호 알림, 칭호 「꺼지지 않는 등불」). **`main`과 `main-1ol1pj`가 같은 커밋**이고, 공개 사이트·온라인 서버 모두 이 상태로 배포돼 있습니다.
- 검사: 타입 검사 통과 (서버 포함), 시험 23개 파일 213개 통과, 빌드 통과.
- 개발 단계 (기획서 20절):

| 단계 | 상태 |
| --- | --- |
| M0 세팅·자동 검사·배포 | 끝 |
| M1 규칙 엔진 | 끝 |
| M2 필드·전투 화면 | 끝 (원작 영상 기준 연출 맞춤) |
| M3 봇 | 끝 (보통·쉬움) |
| M4 온라인 (대기실·방·채팅·온라인 대전) | 끝 (2026-12-14), 그 뒤 기능 계속 추가 |
| M5 그림·소리 | 그림 대부분 끝 (7절), 소리는 코드로 만든 효과음만 (`src/game/sfx.ts`, 음악 없음) |
| M6 계정·GP·카드 공방·맵·체스맨 79종 | 카드 공방(「불씨 보관소」)·보유 카드 제한·맵 6종·체스맨 79종 데이터와 그림은 있음. **계정(로그인)과 서버 저장은 아직** |
| M7 기사단·대회·관전 | 관전(구경)만 있음. 기사단·대회·채널은 아직 |

### 3-2. 이미 있는 기능 (요약 — 자세한 것은 기획서 해당 절)

- **처음 화면** (`TitleScene`)
  - 온라인 대전·대기실, 대기방, 빠른 시작(나 + 봇 3), 구경하기(봇끼리), 도감
  - 오늘의 도전 + 「순위 ▶」, 하다 만 판 이어 하기, 하던 온라인 판으로 돌아가기
  - 위쪽: 내 연대기, 규칙, 설정, 전체 화면
  - 처음 실행하면 프롤로그와 이름 적기부터 (`PrologueScene`)
- **대기방 (한 기기)** (`LobbyScene`, `src/rules/lobby.ts`)
  - 방 설정: 맵 6종 + 무작위, 소환수치 상한, 룰(정식전·매너전·막템전·사용자 지정)
  - 경기 방식(개인전·팀전), 턴 제한, 봇 실력, 전투 없음
  - 자리 6칸, 편성 화면(팀 4줄 × 공격·방어·지력), 편성 저장 칸 3개, 연전
- **필드** (`FieldScene`, `src/game/field/*`)
  - 원작식 이동 주사위, 맵 위 전투 무대, 굴리기 단추(공격 쪽이 사람이면 눌러야 함), 전투 카드, 어빌리티, 컷인
  - 이길 확률 어림, 한 수 무르기, 기기 건네기(한 기기 여럿)
  - 결과 창: 등유, 판 요약, 공유
  - 다시보기와 끝으로 건너뛰기, 처음 하는 사람 도움말, 진동, 화면 꺼짐 막기, 판 속도
- **연대기** (`ChronicleScene`)
  - 최근 50판, 판 수·승률, 맵별 성적, 체스맨별 전적
  - 칭호 11종 (`achievements`), 기사단 고르기, 다시보기(최근 5판)
- 카드 공방 「불씨 보관소」 (`ShopScene`, `src/rules/shop.ts`), 도감 (`CollectionScene`), 규칙 안내 (`GuideScene`), 설정 (`SettingsScene`)
- **오늘의 도전**
  - 날짜마다 같은 판 (`src/rules/daily.ts`)
  - 온라인 순위표: 서버가 판 기록을 다시 돌려 확인하고 받음
  - 순위표 판 다시보기, 연속 도전 일수, 어제 순위표
- **온라인**
  - 대기실: 방 목록·필터, 방 만들기·비밀번호, 빠른 입장, 전체 채팅·귓속말, 접속자·친구
  - 방: 방장 설정, 봇 넣기·「빈자리 모두 봇」, 편성·준비, 내보내기, 방장 넘기기, 구경꾼, 초대 주소
  - 판: 서버가 진행, 판 중 채팅, 끊겨도 다시 들어가기
  - 전체 목록은 `docs/online-server.md` 5절
- 오프라인 실행: 서비스 워커 `public/sw.js`. 설치형 웹앱: `public/manifest.webmanifest`.

## 4. 개발 환경과 명령

```bash
npm ci
npm run font-chars   # 화면 글을 바꿨으면 꼭 (아래 설명)
npm run typecheck    # tsc --noEmit (게임) + tsc --noEmit -p server (서버)
npm test             # vitest run — 213개
npm run build        # dist/
npm run dev          # http://localhost:5173 (개발 화면, window.game 있음)
npm run server:dev   # 온라인 서버를 내 컴퓨터에 (http://localhost:8787, wrangler)
npm run sim          # 규칙 엔진으로 봇끼리 한 판 글로 돌리기
npx vite-node scripts/net-smoke.ts   # 로컬 서버에 두 기기로 한 판 시험
```

- **`npm run font-chars`**: 게임은 글자를 캔버스에 그리므로, `src/` 안에 쓰인 한글·기호를 모아 `src/game/fontChars.ts`를 만들고 시작할 때 그 글자만 미리 받습니다. 화면 글을 새로 쓰면 반드시 다시 돌리고 그 파일도 같이 커밋합니다. 빠지면 `tests/font-chars.test.ts`가 실패합니다.
- 개발 화면은 서버 주소를 자동으로 `http://<이 컴퓨터>:8787`로 씁니다. 공개 빌드는 `PUBLIC_SERVER`를 씁니다. 기기에 `dbr-server`를 적어 두거나 빌드 변수 `VITE_SERVER_URL`(저장소 변수 `SERVER_URL`)을 주면 그쪽이 먼저입니다.
- 사용자 PC(윈도)에는 Node.js LTS가 `C:\Program Files\nodejs`에 있습니다. 새 셸에 PATH가 없으면 앞에 붙입니다.

## 5. 저장소·가지·커밋·배포

### 5-1. 가지

- `main`: 공개 배포 가지. 올리는 순간 공개 사이트에 배포됩니다.
- `main-1ol1pj`: 지금까지의 작업 가지. 평소 작업은 여기에 올립니다. Codex가 다른 작업 가지를 쓰고 싶으면 사용자에게 알리고 쓰면 됩니다. 다만 서버 자동 배포는 아래 5-4절처럼 `main`과 `main-1ol1pj`에서만 돕니다.

### 5-2. 커밋 전 검사 (꼭 이 순서, 실패를 숨기지 않게)

```bash
set -o pipefail
npm run -s font-chars && npm run -s typecheck && npx vitest run && npm run -s build
```

- `| grep`, `| tail`로 출력을 줄일 때는 반드시 `set -o pipefail`을 켭니다. 예전에 파이프 때문에 실패한 시험이 가려진 채로 배포된 적이 있습니다.
- 가끔 실패하는 시험이 1개 있습니다 (8절). 실패하면 다시 돌려 확인하고, 계속 실패하면 고칩니다.
- 그림 커밋이면 `npx vitest run tests/asset-size.test.ts tests/codex-art.test.ts`도 확인합니다 (그림 크기·manifest 형식).

### 5-3. 커밋 규칙

- 작성자는 GitHub 주소 숨김용 주소를 씁니다.
  ```bash
  git -c user.name=h0623-dev -c user.email=261550809+h0623-dev@users.noreply.github.com commit -m "..."
  ```
- 머리말은 `feat` `fix` `docs` `art` `chore` `test` 중 하나이고, 본문은 한국어로 씁니다. 예: `feat: 오늘의 도전 연속 일수, 어제 순위표 보기`
- 규칙 엔진(`src/rules/`)이나 서버 논리(`src/net/`)를 바꾸면 `tests/`에 시험을 함께 더합니다.

### 5-4. 자동 작업 (`.github/workflows/`)

| 파일 | 언제 | 하는 일 |
| --- | --- | --- |
| `ci.yml` | `main`에 올릴 때, 합치기 요청, 수동 | 시험·빌드 → **GitHub Pages 배포** (빌드 변수 `VITE_SERVER_URL: ${{ vars.SERVER_URL }}`) |
| `server.yml` | `main` **또는 `main-1ol1pj`** 에 `server/**`, `src/net/**`, `src/rules/**`, `package-lock.json`, 자기 파일이 바뀌어 올라갈 때, 수동 | `npx wrangler deploy -c server/wrangler.toml`. 비밀 값 `CLOUDFLARE_API_TOKEN_DICE`, `CLOUDFLARE_ACCOUNT_ID_DICE`(사용자가 2026-12-14 등록, 이름 끝 `_DICE`)를 `CLOUDFLARE_API_TOKEN`·`CLOUDFLARE_ACCOUNT_ID`로 넘김 |
| `codex-art.yml` | `codex-art` 라벨 이슈, 수동 | 저장소 비밀 값 `OPENAI_API_KEY`로 Codex가 그림을 그려 가지를 올림. **비밀 값이 없어 지금은 쓰지 않음** |

- **주의:** 서버는 작업 가지에 올려도 공개 서버에 바로 배포됩니다. 그래서 서버와 주고받는 글 모양(`src/net/protocol.ts`)을 바꿀 때는 예전 화면과도 맞물리게(새 필드는 선택 사항으로) 만들어 왔습니다.
- 규칙 엔진을 바꾸면 서버도 다시 배포됩니다. 그러면 공개 사이트(옛 규칙)와 서버(새 규칙)가 잠시 어긋날 수 있습니다. 규칙을 바꾼 작업은 되도록 빨리 사용자에게 배포를 권합니다.

### 5-5. 공개 배포 절차 (「배포해줘」를 받았을 때만)

```bash
git fetch origin main
git merge-base --is-ancestor origin/main HEAD   # main이 내 작업 가지 안에 있는지 (빨리 감기로만 올림)
set -o pipefail
npm run -s font-chars && test -z "$(git status --short)" && npm run -s typecheck && npx vitest run && npm run -s build
git push origin HEAD:main
```

- 올린 뒤 자동 검사(`CI`)와 서버(`Server`) 결과가 성공인지 확인하고 보고합니다.
- 확인은 GitHub Actions 화면이나 `gh run list` 등으로 합니다.

## 6. 코드 지도

| 위치 | 역할 |
| --- | --- |
| `src/main.ts` | Phaser 게임 만들기, 장면 등록. 개발 화면에서만 `window.game` |
| `src/rules/` | **순수 규칙 엔진** (Phaser·DOM import 금지). `index.ts`가 모두 내보냄 |
| `src/rules/game/engine.ts` | `applyAction(state, action)` → `{state, events}`. 턴 진행·전투·카드·발판. 화면은 `events`를 하나씩 연출 |
| `src/rules/game/state.ts`, `setup.ts`, `legal.ts`, `query.ts` | 상태 모양, `createGame(config)`, `legalActions`, 조회 |
| `src/rules/game/bot.ts` | `botAction`(보통), `easyBotAction`, `botActionFor(level)`, `timeoutAction`. **같은 상태면 같은 행동**(결정적). 오늘의 도전 검증이 이것에 기댐 |
| `src/rules/game/result.ts`, `stats*.ts`, `simulate.ts` | 결과·등유 배분, 판 요약, 봇끼리 돌리기 |
| `src/rules/battle.ts`, `ability.ts`, `attribute.ts`, `tiles.ts`, `movement.ts`, `map.ts`, `team.ts`, `cost.ts` | 전투 판정, 어빌리티, 속성, 발판, 이동, 맵, 팀, 소환수치 |
| `src/rules/data/` | 체스맨 79종, 아이템 카드 21종, 수문장 15종, 맵 6종(`maps.ts`, `maps-more.ts`, `mapkit.ts`), 장 첫머리 글귀, 규칙 안내 |
| `src/rules/lobby.ts` | 대기방 설정 → `GameConfig` (`roomConfig`, `defaultSeats`, `autoFormation`, `formationProblems`) |
| `src/rules/chronicle.ts` | 연대기 저장 형식(`ChronicleSave`), `chronicleEntry`, `addGame`, 칭호 `achievements`, `newAchievements` |
| `src/rules/replay.ts` | 다시보기 기록 (`packReplay`, `replayConfig`), 이어 하기 기록 |
| `src/rules/daily.ts` | 오늘의 도전 (`dayKey`, `dailyConfig`, `addDaily` 연속 일수, `prevDay`) |
| `src/rules/shop.ts`, `series.ts` | 카드 공방, 연전 |
| `src/net/protocol.ts` | 온라인 주고받는 글 모양, `cleanText`, `parseMessage` |
| `src/net/lobby-core.ts`, `room-core.ts` | 대기실·방 서버 논리 (플랫폼과 무관, `tests/net.test.ts`) |
| `src/net/daily-board.ts` | 오늘의 도전 순위표: `verifyDaily`(판을 다시 돌려 확인), `addEntry`, `boardView`, `dayAccepted` |
| `src/net/invite.ts` | 방 초대 주소 `?room=…&pw=…` |
| `server/src/worker.ts`, `server/wrangler.toml` | 클라우드플레어 포장: `/lobby`, `/room/<id>` 웹소켓, `/daily`, `/daily/replay` |
| `src/game/net.ts` | 브라우저 쪽 연결: `LobbySession`, `RoomSession`, `online`, `serverUrl`, 이어 들어가기, 초대, 순위표 주고받기 |
| `src/game/*Scene.ts` | 장면: `boot` `title` `prologue` `lobby` `field` `chronicle` `collection` `shop` `guide` `settings` `online`(대기실) `online-room`(방) |
| `src/game/FieldScene.ts` | 판 화면 전체 (약 1550줄): 사건 연출 순서, 메뉴, 결과 창, 저장, 온라인 모드(`FieldData.online`) |
| `src/game/field/` | `BoardView`(맵 판·카메라·말), `BattleStage`(전투 무대·굴리기 단추), `Dice`, `Dock`(아래 손패·단추), `PlayerBar`, `CutIn`, `BattleFx`, `MapFx` |
| `src/game/theme.ts`, `chrome.ts`, `layout.ts` | 색·글자·단추(`button`은 `pointerdown`으로 동작), 가죽·양피지 장식, 세로 화면 배치 |
| `src/game/save.ts`, `device.ts`, `sfx.ts`, `fonts.ts`, `assets.ts`, `portrait.ts` | 기기 저장, 진동·공유·화면 켜 두기, 효과음, 글꼴, 그림 불러오기(manifest id로 찾고 없으면 대체 표시) |
| `src/game/dailyBoard.ts` | 오늘의 도전 순위표 창 |
| `scripts/` | `codex-art.ts`(그림 그리기·줄이기), `font-chars.ts`, `map-guide.ts`, `simulate.ts`, `net-smoke.ts`, `tripo.ts`(보류) |
| `tools/` | 3D 모델 → 말 그림 렌더 (Tripo 보류 중이라 안 씀) |
| `tests/` | 23개 파일. 규칙·대기방·연대기·온라인·순위표·초대·글꼴·그림 크기·공개 저장소 검사 |

### 6-1. 기기 저장 (`localStorage`) 열쇠

| 열쇠 | 내용 |
| --- | --- |
| `dbr-chronicle` | 연대기 (판 기록·등유·보유 카드·이름·기사단·오늘의 도전·프롤로그 봄) |
| `dbr-replays` | 다시보기 최근 5판 |
| `dbr-ongoing` | 하다 만 판 (이어 하기) |
| `dbr-lobby`, `dbr-formations` | 대기방 설정, 편성 저장 칸 |
| `dbr-tips` | 본 도움말 |
| `dbr-speed`, `dbr-buzz`, `dice-sfx` | 판 속도('3'=빠르게), 진동, 효과음 |
| `dbr-client` | 기기 번호 (온라인 자리·순위표 주인) |
| `dbr-server` | 서버 주소 바꾸기 (시험용) |
| `dbr-online-game` | 하던 온라인 판 (3시간) |
| `dbr-friends`, `dbr-room-filter` | 친구 목록(50명), 대기 중인 방만 보기 |

설정 화면의 「기록 모두 지우기」 목록은 `src/game/SettingsScene.ts`의 `GAME_KEYS`입니다. 새 열쇠를 만들면 거기에도 넣을지 생각합니다.

## 7. 그림 (`art/manifest.json`)

- 이제 **Codex가 그림을 직접 그립니다.** 절차는 `AGENTS.md` 「아트 작업 절차」 그대로입니다. 화풍은 `art/STYLE_GUIDE.md`, 손·소품 검수 규칙도 `AGENTS.md`에 있습니다.
- 사용자가 정한 그림 모델: **GPT-6.3-Astra (`gpt-6.3-astra`)** (2026-12-12 「아스트라 6.3」).
- 그린 뒤 게임용 크기로 줄이기: `npm run codex-art -- webp <id...>`
  - Codex를 부르지 않고 이미 있는 파일을 manifest 크기·webp로 줄입니다.
  - 말 그림·수문장·동작 그림은 투명 여백을 자르고 발 아래 여백을 맞춥니다.
  - 앱 아이콘은 512×512 PNG입니다.
- `npm run codex-art -- list`: 그릴 차례인 항목을 봅니다.
- `--dry-run`: 각 항목에 넣을 지시문과 참고 그림을 확인합니다. Claude는 이 도구로 Codex CLI(`codex exec`)를 불러 한 장씩 그리게 했습니다.

### 7-1. 그림 현황 (2026-12-15)

| 종류 | 끝남 | 요청 중 (`requested`) |
| --- | --- | --- |
| 체스맨 카드 일러스트 `chessman-card` | 79 | |
| 필드 말 그림 `chessman-piece` | 79 | |
| 3D 기준 그림 `chessman-ref` | 18 | |
| **전투 동작 그림 `chessman-pose`** (돌진 `run`·타격 `strike`·점프 `jump`) | 171 | **66** (22명 × 3: osric, mara, falk, vesna, pip, rosa, finn, otto, zara, leon, nadia, brix, kaelen, vesper, aurel, lunette, theodric, morwen, soren, elwin, fog-wraith, soot-hound) |
| 효과 `fx` | 113 | |
| 수문장 `keeper` 15, 발판 아이콘 `tile-icon` 20, 아이템 카드 `item-card` 21, 맵 배경 `map-bg` 6 | 모두 | |
| **앱 아이콘 `app-icon`** | (예전 그림이 `public/icons/icon-512.png`에 있음) | **1** — 사용자가 2026-12-15 시안 6번 「검과 주사위」를 고름. 엇갈린 기사 검 두 자루 뒤에 큰 상아색 주사위(진홍·금 눈), 진홍→남색 배경, 글자 없음, 가운데 80% 안. manifest의 `prompt`·`notes`에 자세히 있음. 새 그림이 생기면 예전 파일을 바꿈 |
| **대표 그림 `key-art`** | 6 (2개 승인) | **5** — `concept-b`, 프롤로그 그림 `prologue-1`~`prologue-4` |
| 체스맨 3D 모델 `chessman-model` (Tripo) | | 18 — **보류**. 사용자가 「나중에」라고 함. 먼저 권하지 않음 |

- 동작 그림이 없는 체스맨은 게임이 말 그림으로 대신 보여 줍니다. 그래서 그림이 없어도 게임은 돌아갑니다.
- Claude 쪽 그리기는 Codex 사용량 한도(2026-12-19 오전 7:59까지)에 걸려 멈춰 있었습니다. 위 요청 중인 그림을 그리는 것이 남은 일입니다.
- **앱 아이콘이 생기면 사용자에게 먼저 보여 주고** 마음에 드는지 물어봅니다. 그다음 배포합니다.

## 8. 알려진 문제와 주의할 점

- **가끔 실패하는 시험이 1개** 있습니다. 여러 번 다시 돌리면 통과합니다. 어느 시험인지는 아직 특정하지 못했습니다. 컴퓨터가 바쁠 때 오래 걸리는 시험(판을 끝까지 돌리는 것)이 시간 제한에 걸리는 것으로 보입니다. 고치게 되면 그 시험의 시간 제한을 늘리거나 판을 줄입니다.
- **서버 상태는 지속 객체 메모리에만 있습니다.** 서버가 다시 켜지면 방과 판이 사라집니다.
  - 예외: 오늘의 도전 순위표와 그 판 기록은 대기실 객체 저장소에 남습니다. 열쇠는 `daily:날짜`, `dailyrec:날짜:기기`이고 사흘 뒤 지워집니다.
- **로그인이 없습니다.** 이름은 각자 적은 것이라 순위표·대기실에 같은 이름이 있을 수 있습니다. 등유·카드·연대기는 기기에만 있습니다.
- 클라우드플레어 무료 요금제를 씁니다.
  - 오늘의 도전 확인(가장 긴 판 233수)이 공개 서버에서 0.5초 안에 끝나는 것을 확인했습니다.
  - 서버 쪽 일을 무겁게 만들면 시간 제한을 생각합니다.
- 오늘의 도전 날짜는 **기기의 현지 날짜**입니다. 서버는 서버 날짜(UTC) 앞뒤 하루까지만 받습니다.
- 공개 서버 어제(2026-12-14) 순위표에 Claude가 시험으로 올린 「시험」 기록이 1개 있습니다. 사흘 뒤 저절로 지워집니다.
- `README.md`에는 예전 가제 「Dice Board RPG (가제)」와 「휴대폰은 가로로」 같은 옛 문구가 남아 있습니다. 고쳐도 됩니다.
- **Claude가 예약해 둔 작업이 하나 남아 있습니다.**
  - 이름: 「앱 아이콘·체스맨 그림 그리기 (한도 풀린 뒤)」, 2026-12-19 08:30(UTC)에 Claude 클라우드 대화에서 실행됩니다.
  - 내용: 앱 아이콘과 동작 그림을 그려 `main-1ol1pj`에 커밋합니다.
  - Codex가 같은 그림을 그리면 겹칠 수 있습니다. 그래서 사용자에게 취소할지 물어봤습니다. Codex는 먼저 `git pull`로 최신을 받고, 같은 파일을 동시에 고치지 않게 조심합니다.

## 9. 화면 확인 방법 (브라우저 자동 조작)

Claude는 Playwright(크로미움)로 화면을 열어 사진을 찍어 확인했습니다. 같은 방법을 쓸 수 있습니다.

- 개발 서버에서만 `window.game`이 있습니다. 장면은 `game.scene.getScene('field')` 처럼 찾습니다.
- 규칙 엔진은 브라우저에서 `await import('/src/rules/index.ts')`, 연결 코드는 `await import('/src/game/net.ts')`로 불러 씁니다.
- 첫 실행 화면(프롤로그)을 건너뛰려면 페이지를 열기 전에 기기 저장값을 넣습니다.
  ```js
  localStorage.setItem('dbr-chronicle', JSON.stringify({ version: 1, oil: 0, entries: [], prologueSeen: true, name: '가람' }));
  localStorage.setItem('dbr-tips', JSON.stringify(['turn', 'branch', 'attack', 'battle-card']));  // 도움말 안 띄우기
  ```
- 바로 판 열기:
  - 사람 1명 + 봇: `scene.start('field', { humans: [0] })`
  - 봇끼리: `{ humans: [] }`
  - 시드 고정: `{ humans: [0], seed: 21 }`
- 사람 차례를 자동으로 두기 (300ms마다):
  ```js
  const f = game.scene.getScene('field');
  if (!f.busy && !f.netWait && !f.handoff && f.state.pending.kind !== 'over' && f.humans.has(f.state.pending.player)) f.act(R.botAction(f.state));
  ```
- **전투에서 사람이 공격 쪽이면 굴리기 단추를 눌러야 진행됩니다.** 자동 조작은 아래처럼 누릅니다. 이걸 빼먹으면 판이 멈춘 것처럼 보입니다.
  ```js
  const rb = f.overlay?.rollBtn;
  if (rb && rb.disc.input?.enabled) rb.disc.emit('pointerup');
  ```
- 화면 단추(`theme.ts`의 `button`)는 `pointerdown`으로 동작합니다. 자동 조작으로 누를 때는 단추 컨테이너 안의 세 번째 자식(투명 누름 영역)에 `emit('pointerdown')`을 보냅니다.
- 끝나기 직전 판을 바로 보려면 이어 하기 기록을 만들어 엽니다.
  - `scene.start('field', { humans: [0], resume: { version: 1, record: R.packReplay(config, actions.slice(0, -3), 시각), humans: [0], turnTime: 30, lobby: false, playedMs: 400000 } })`
  - 오늘의 도전이면 `daily: 날짜`를 함께 넣습니다.
- 그래픽 카드 없는 컴퓨터에서 헤드리스 크로미움은 초당 약 10장밖에 안 그립니다. 영상을 매끄럽게 찍으려면 `game.loop.stop()` 뒤에 `game.step(t, 40)`으로 한 장면씩 진행하며 사진을 찍고 ffmpeg로 묶습니다.
- 사진은 휴대폰 세로 크기(창 390×844 또는 400×800)로 찍습니다.
- 온라인 시험: `npm run server:dev`와 `npm run dev`를 함께 켭니다. 브라우저 창을 두 개 열어, 기기 번호(`dbr-client`)와 이름을 서로 다르게 넣습니다.
  - 대기실에서 `N.online.lobby.send({ t: 'create', title: '시험' })`, 다른 쪽은 `{ t: 'quick' }`.
  - 방에서는 `N.online.room.send({ t: 'ready', ready: true })` 등. 글 모양은 `src/net/protocol.ts`.

## 10. 남은 일과 다음 후보

### 10-1. 사용자 결정을 기다리는 것

- 기획서 21절
  - [제안] 표시 규칙(턴 순서, 유닛 선택, 카드 순서, 게이지 충전량 등) 승인
  - A안 장치(프롤로그·장 첫머리 그림, 시즌, 로칸↔바르도스 특별 글귀)
  - **마물 카드 얻는 방법** (아직 정하지 않아 공방에서 팔지 않음)
- 최근 [제안]으로 넣고 사용자 의견을 아직 듣지 못한 것
  - 연전 점수, 공방 가격, 팀전 기기 건네기 가림막, 90초 지급 조건과 빠른 속도의 관계
  - 내보내기·방장 넘기기 두 번 누르기
  - 판 중 채팅의 짧은 말 4개
  - 이어 들어가기 3시간, 친구 50명, 대기 중인 방만 보기
  - 칭호 「먼 곳의 등불」「꺼지지 않는 등불」
  - 초대 주소에 비밀번호 포함, 빈자리 모두 봇
  - 오늘의 도전 순위표·다시보기·연속 일수

### 10-2. 다음에 만들 만한 것 (Claude가 보던 후보)

- **그림:** 7-1절의 요청 중인 그림 (앱 아이콘 먼저 → 사용자 확인).
- **온라인 M6·M7** (`docs/online-server.md` 4절)
  - 계정(로그인)과 등유·카드 서버 저장 (데이터베이스 결정 필요 → 사용자에게 물어봄)
  - 채널 선택(초보·일반·대회·기사단)
  - 기사단(길드), 대회 방(토너먼트 대진표)
  - 욕설 거르기
- **원작 확인 거리:** 원작에서 방어 쪽도 굴리기 단추를 따로 누르는지 (지금은 공격 쪽만 누름. `docs/handoff.md` 3-2절).
- **원작 규칙 중 자료가 없어 빠진 것:** 「시간 안에 아무도 골인하지 못하면 전원 몰수」. 제한 시간 자료가 없어 넣지 않았습니다 (기획서 15절).
- **소리:** 지금은 코드로 만든 효과음뿐이고 음악은 없습니다 (M5).
- 아바타 꾸미기 (기획서 3절 보조 화면, 그림 필요).

### 10-3. 사용자 쪽 설정·비밀 값 (이미 되어 있음)

- GitHub 저장소 비밀 값: `CLOUDFLARE_API_TOKEN_DICE`, `CLOUDFLARE_ACCOUNT_ID_DICE` (서버 배포용).
- `OPENAI_API_KEY`는 없습니다 (`codex-art.yml` 자동화를 쓰려면 사용자가 넣어야 함).
- 저장소 변수 `SERVER_URL`은 비어 있어도 됩니다 (`PUBLIC_SERVER`를 씀).
- Tripo 키는 사용자 PC의 `.env.local`에만 있습니다 (보류 중).

## 11. 이번 Claude 대화(2026-12-14~15)에서 한 일

| 커밋 | 날짜 | 내용 |
| --- | --- | --- |
| `e6931c4` | 2026-12-15 | 새 칭호 알림, 칭호 「꺼지지 않는 등불」(오늘의 도전 7일 연속) |
| `b6b51ba` | 2026-12-15 | 오늘의 도전 연속 일수, 어제 순위표 보기 |
| `bc1162f` | 2026-12-15 | 오늘의 도전 순위표에서 남의 판 다시보기 |
| `9ccdf5f` | 2026-12-15 | 오늘의 도전 온라인 순위표 (서버가 판을 다시 돌려 확인) |
| `74b88d9` | 2026-12-15 | 온라인 대기방 「빈자리 모두 봇」 |
| `922afda` | 2026-12-15 | 온라인 방 초대 주소 |
| `4565d7a` | 2026-12-15 | 온라인 방장 넘기기, 구경꾼 목록 |
| `e31979f` | 2026-12-15 | 앱 아이콘 다시 요청 — 시안 6번 「검과 주사위」 |
| `3c8e712` | 2026-12-15 | 게임 이름 「굴려라 기사단」 확정 (제목 화면·공유 글·웹앱 이름·문서) |
| `1bab83e` | 2026-12-15 | 빠른 입장이 내보낸 방 피함, 대기 중인 방만 보기, 연대기 온라인 표시 |
| `179b8b2` | 2026-12-15 | 온라인 대기실 친구 |
| `be94b1b` | 2026-12-15 | 하던 온라인 판으로 돌아가기 |
| `f69aaaf` | 2026-12-15 | 방장 내보내기, 판 중 채팅 창 |
| `c3af095` | 2026-12-15 | 공개 온라인 서버 주소 연결 |
| `ad6b685` 이전 | 2026-12-14 | 온라인 대전 전체(대기실·방·판), 서버 자동 배포, 카드 공방·보유 카드 제한, 맵 6종, 체스맨 79종, 설정·이어 하기·오프라인 등 (`git log`) |

그 밖에 사용자 요청으로 한 판 전체 녹화 영상을 만들어 보여 줬습니다 (저장소에는 넣지 않음).

## 12. Codex 첫 대화 시작 문장 (사용자가 붙여 넣을 글)

```text
이 저장소(h0623-dev/dice-board-rpg)는 「주사위의 잔영 : 포립」을 표준 레퍼런스로 만드는 웹 주사위 보드게임 「굴려라 기사단」입니다. 지금까지 Claude(Claude Code)로 개발하던 것을 이제 당신(Codex)이 이어서 개발합니다.

[절대 규칙]
1. 저에게 보이는 모든 글은 한국어로만 씁니다. 영어 단어·약어도 섞지 않습니다 (예: Pages → 공개 사이트, CI → 자동 검사, PR → 합치기 요청). 코드·파일 경로·명령어·주소 자체만 예외입니다.
2. 표준 레퍼런스는 「주사위의 잔영 : 포립」 원작입니다. 규칙과 수치는 원작 그대로, 이름·그림·음악·화면 모양은 새로 만듭니다. 자료가 없어 새로 정한 것은 기획서에 [제안]으로 표시합니다.
3. 공개 배포(main에 올리기)는 제가 「배포해줘」라고 할 때만 합니다. 평소에는 작업 가지 main-1ol1pj에 올립니다.

[시작하면 할 일]
1. docs/codex-handoff.md(인수인계 문서)를 끝까지 읽고, 거기 적힌 순서대로 CLAUDE.md, docs/game-design.md, docs/online-server.md를 읽어 주세요.
2. main-1ol1pj 가지를 받아 npm ci 후 npm run typecheck, npm test(213개), npm run build가 통과하는지 확인해 주세요.
3. 마지막 커밋이 e6931c4 또는 그 뒤의 인수인계 문서 커밋인지 확인해 주세요.
4. 한국어로 짧게 정리해 주세요: 지금 상태, 이 환경에서 되는 것과 안 되는 것(화면 확인, 그림 그리기, 온라인 서버 시험). 그리고 다음에 할 일 후보를 두세 개 제안해 주세요.
```
