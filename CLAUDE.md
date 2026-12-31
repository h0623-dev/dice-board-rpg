# CLAUDE.md — Claude 작업 지침

## 프로젝트

- **게임 이름: 「굴려라 기사단」** (사용자 결정 2026-12-15, 부제 「등불 전쟁 연대기」. 예전 가제 「다이스 소환사」).
- 웹 기반 2~6인 주사위 보드게임 (개인전, 팀전 2:2·3:3 — 사용자 결정 2026-12-13, 원작은 2~8인). 기획서는 [docs/game-design.md](docs/game-design.md).
- **[절대 규칙] 표준 레퍼런스는 「주사위의 잔영 : 포립」** (2001년 소프트맥스, 4LEAF 서비스 원작. 사용자 지시 2026-12-11). 팬 리메이크 영상·2018 카카오판은 원작 자료가 없는 부분만 보조로 참고하고, 원작과 다르면 원작을 따릅니다. 어느 자료를 따랐는지 [docs/reference-analysis.md](docs/reference-analysis.md)에 적습니다.
- **규칙과 수치는 원작을 그대로 따릅니다** (사용자 요청). 단, 게임 제목, 캐릭터, 세계관 고유명사, 아이템 이름, 아트, 음악, UI 모양, 맵 배치를 그대로 옮기지 않습니다 (화면의 정보 배치 순서는 참고 가능). 기준은 [docs/reference-analysis.md](docs/reference-analysis.md).
- 테마: **A안 「등불 전쟁 연대기」 확정** (사용자 결정 2026-12-11, 2안 화면 장식 + 4안 캐릭터 혼합). 세계관·이름·화면 장식은 [docs/game-design.md](docs/game-design.md) 2·4·12·13·18절, 전문은 [docs/theme-blend-proposals.md](docs/theme-blend-proposals.md) A절.
- 현재 단계: **시안 B「HD 리마스터」 확정 (2026-12-09).** 진행 상황은 [docs/game-design.md](docs/game-design.md) 20절 개발 단계(M0~M7) 기준. 1차 기획안(하늘섬·픽셀 로그라이트 등)은 원작과 너무 달라 폐기됨.
- 원작 규칙에서 임의로 벗어나지 않습니다. 자료가 없어 새로 정한 규칙은 기획서에 [제안]으로 표시돼 있고, 바꿀 때는 사용자 확인을 받습니다.
- **[절대 규칙] 사용자에게 보이는 모든 글은 한국어로만 씁니다. 영어 금지.** 답변, 작업 중 짧은 알림, 할 일 목록, 마무리 요약, 명령 설명, 질문 창 모두 해당 (사용자 지시 2026-12-10, 2026-12-11 다시 확인). 영어 단어·약어도 섞지 않습니다 (예: Pages → 공개 사이트, CI → 자동 검사). 코드·파일 경로·명령어·주소 자체만 예외.

## 역할 분담

- Claude: 기획 문서, 게임 코드, 테스트, 아트 요청서.
- Codex: **이미지** (체스맨 카드 일러스트, 수문장, 아이템, 발판, 맵 배경, 체스맨 전신 기준 그림, 앱 아이콘). Claude는 PNG/JPG/WebP 아트나 일러스트 SVG를 코드로 직접 그리지 않습니다.
- **Claude가 Codex를 직접 불러 그리게 합니다** (사용자 지시 2026-12-10 "CODEX로 그릴 수 있게 연결"): `npm run codex-art -- list | <id...> | --all [--kind ...]`. 사용자 PC에서는 Codex 앱의 `codex.exe`를, **클라우드 대화에서는 `npm i -g @openai/codex`로 설치한 `codex`를** ChatGPT 로그인으로 써서 `codex exec`로 AGENTS.md 절차를 한 항목씩 실행합니다 (클라우드 설정은 [docs/handoff.md](docs/handoff.md) 4-1절, 2026-12-11 연결 확인). **Codex 모델은 GPT-6.3-Astra(`gpt-6.3-astra`)** 를 씁니다 (사용자 지시 2026-12-12 「아스트라 6.3」, `codex-art`의 기본값). 이미 만든 카드 일러스트를 참고 그림으로 함께 보내 화풍을 맞춥니다. 그림 1장에 몇 분 걸리고 사용자의 ChatGPT 사용량을 씁니다.
- 화풍은 [art/STYLE_GUIDE.md](art/STYLE_GUIDE.md) 2절 **애니메이션풍** (사용자 지시 2026-12-10 "만화 애니메이션 같은 게임 캐릭터"). 처음 카드 8종은 Claude가 Hugging Face Z-Image Turbo로 만들었습니다 (`producer: "z-image"`, 시드 20261210).
- 크게 보이는 그림은 `tools/sharpen.py`로 점 수만 1.5~2배로 늘려 또렷하게 합니다 (새로 그리는 것이 아님, 2026-12-31). Codex가 그림을 다시 그리면 `tests/big-art.test.ts`가 「낡음」으로 알려 주니 그때 이 도구를 다시 돌립니다.
- **지금은 그림을 Codex로만 만듭니다** (사용자 결정 2026-12-10, 2026-12-17 3D 제외). 필드 말 그림(`chessman-piece`)도 Codex가 2D로 그립니다 (카드 + 전신 기준 그림을 참고 그림으로).
- **게임에 3D는 넣지 않습니다** (사용자 결정 2026-12-17 「게임에 3D를 넣지 않을꺼야」). 체스맨 3D 모델(Tripo)과 렌더 도구는 지웠고, 말 그림은 Codex가 그린 2D 그림을 씁니다.
- 개발 중 임시 표시는 코드로 그린 단색 도형과 텍스트 플레이스홀더만 허용합니다.

## 이미지가 필요할 때

1. `art/manifest.json`에 항목을 추가합니다. (`status: "requested"`, 형식은 [AGENTS.md](AGENTS.md))
2. 코드는 manifest의 `id`로 에셋을 찾고, 파일이 없으면 플레이스홀더로 대체합니다.
3. 아트 요청 이슈를 만듭니다.
   ```
   gh issue create --label codex-art --title "[art] <요약>" --body "manifest id: <id 목록>"
   ```
4. Claude가 `npm run codex-art -- <id...>`로 바로 그리게 합니다 (위 역할 분담). 또는 `codex-art` 라벨이 붙으면 GitHub Actions가 Codex를 실행합니다 (`OPENAI_API_KEY` 시크릿과 Actions 결제가 될 때).
5. Codex PR이 올라오면 이미지 경로와 manifest 상태를 확인하고 코드에 연결합니다.

## 기술 스택 (확정)

- TypeScript + Vite + Phaser 3 (브라우저, 데스크톱·모바일 공용). Node 22.
- 화면: **휴대폰 세로 화면 기준** (사용자 결정 2026-12-11 「모바일 버전으로 새롭게 구축」, 세로 선택). 게임 크기 너비 720, 높이는 폰 비율에 맞춰 1280~1600 (Scale.FIT, `src/game/layout.ts`의 `gameHeight`·`portraitLayout`). 위에서부터 차례·메뉴 → 플레이어 칩 → 맵 판 → 아래 엄지 자리(내 체스맨·손패·행동 단추. 고를 것이 없으면 한 줄로 접힘, 굴리기는 판 구석의 북 하나). 전투와 결과는 화면 전체를 씀. 화면마다 가장 큰 단추는 하나 ([docs/direction.md](docs/direction.md)). 단추 높이 48px 이상, 글자 17px 이상 (720 너비는 폰에서 약 0.5배로 보이므로), 마우스 올리기(hover)에 기대지 않고 누르기로 동작. 모바일 웹(PWA) 먼저, 앱 포장은 나중 (사용자 결정 2026-12-10).
- **[절대 규칙] UI는 HTML로 짜지 않습니다** (사용자 지시 2026-12-27 「UI는 절대 HTML로 짜지마」). 단추·글·창·목록·입력 칸 모양 등 화면에 보이는 것은 모두 Phaser로 그립니다. HTML 요소·CSS로 꾸민 화면(`document.createElement`로 만든 화면 요소, `this.add.dom`, `index.html`에 더하는 화면 요소)을 쓰지 않습니다. 예전 HTML 부분은 2026-12-27에, 마지막으로 남아 있던 개인정보 처리방침 쪽은 2026-12-28에 옮겼습니다 (`src/game/PrivacyScene.ts`, 사용자가 같은 날 다시 강조). `tests/no-html-ui.test.ts`가 HTML 화면이 다시 들어오는 것을 막습니다. 이 시험의 허용 목록을 늘리지 말고 Phaser로 그리세요. 글자 입력은 `src/game/textInput.ts`(칸·글자·커서를 Phaser로 그림)를 씁니다. 예외는 둘뿐입니다: 휴대폰 자판을 띄우는 보이지 않는 입력 칸(`textInput.ts` 안, 캔버스만으로는 자판이 뜨지 않음), 게임 코드를 받기 전 「불러오는 중」을 그리는 그림판(`index.html`의 `#boot` 캔버스).
- 게임 규칙은 렌더링과 분리된 순수 TS 모듈 `src/rules/` (시드 고정 난수, Vitest 테스트). 이 폴더에서는 Phaser·DOM을 import하지 않습니다.
- 검증: `npm run typecheck`, `npm test`, `npm run build`. GitHub Actions `ci.yml`이 push마다 실행합니다. 사용자 PC에는 Node.js LTS(26.x, `C:\Program Files\nodejs`)가 설치돼 있어 로컬에서도 실행할 수 있습니다. 새로 연 셸에 PATH가 없으면 그 경로를 앞에 붙입니다.
- 저장소: **공개** (사용자 지시 2026-12-10 "공개로 전환해서 개발"). 누구나 코드와 그림을 볼 수 있으므로 비밀 값·개인정보(실명, 개인 이메일, 로컬 경로의 사용자 이름)를 커밋하지 않습니다. 커밋 작성자는 GitHub noreply 주소.
- 배포: **GitHub Pages** https://h0623-dev.github.io/dice-board-rpg/ (사용자 결정 2026-12-10). `ci.yml`이 `main` push마다 검사·빌드를 통과하면 자동 배포합니다. 그래서 `main`에 올리는 것은 곧 공개 배포입니다 — 테스트와 빌드를 확인하고 올립니다.
- 온라인 멀티플레이는 2단계 (WebSocket 서버)

## 작업 규칙

- 커밋 메시지 prefix: `feat` `fix` `docs` `art` `chore` `test`. 한국어 본문 가능.
- 규칙 엔진 변경에는 테스트를 함께 추가합니다.
- 단추가 아닌 물체의 누름은 `pointerup`을 직접 달지 말고 `src/game/theme.ts`의 `onPress`를 씁니다. 창이 누르는 순간 닫힐 때 뒤에 있던 것이 눌리는 것을 막습니다 (`tests/press.test.ts`).
- 비밀 값(API 키 등)을 코드나 문서에 쓰지 않습니다.
- **배포할 때마다 `src/game/news.ts`의 `NEWS` 맨 앞에 이번에 바뀐 것을 한 묶음 더하고**, 사용자에게도 무엇을 업데이트했는지 목록으로 알립니다 (사용자 요청 2026-12-16).
