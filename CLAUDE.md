# CLAUDE.md — Claude 작업 지침

## 프로젝트

- 웹 기반 2~8인 주사위 보드게임. 레퍼런스는 2001년 소프트맥스 「주사위의 잔영」. 기획서는 [docs/game-design.md](docs/game-design.md).
- **규칙과 수치는 원작을 그대로 따릅니다** (사용자 요청). 단, 게임 제목, 캐릭터, 세계관 고유명사, 아이템 이름, 아트, 음악, UI 모양, 맵 배치를 그대로 옮기지 않습니다 (화면의 정보 배치 순서는 참고 가능). 기준은 [docs/reference-analysis.md](docs/reference-analysis.md).
- 현재 단계: **시안 B「HD 리마스터」 확정 (2026-12-09).** 진행 상황은 [docs/game-design.md](docs/game-design.md) 20절 개발 단계(M0~M7) 기준. 1차 기획안(하늘섬·픽셀 로그라이트 등)은 원작과 너무 달라 폐기됨.
- 원작 규칙에서 임의로 벗어나지 않습니다. 자료가 없어 새로 정한 규칙은 기획서에 [제안]으로 표시돼 있고, 바꿀 때는 사용자 확인을 받습니다.
- 사용자와는 한국어로 소통합니다.

## 역할 분담

- Claude: 기획 문서, 게임 코드, 테스트, 아트 요청서.
- Codex: **이미지** (수문장, 아이템, 발판, 맵 배경, 체스맨 3D 변환용 기준 그림). Claude는 PNG/JPG/WebP 아트나 일러스트 SVG를 코드로 직접 그리지 않습니다.
- **체스맨 카드 일러스트는 Claude가 Hugging Face Z-Image Turbo로 만듭니다** (사용자 지시 2026-12-10: "만화 애니메이션 같은 게임 캐릭터"). 화풍은 [art/STYLE_GUIDE.md](art/STYLE_GUIDE.md) 2절 애니메이션풍, manifest `producer: "z-image"`, 시드 20261210, 864×1152 webp. 무료 ZeroGPU 할당량이 하루 8장 안팎이라 나눠서 만듭니다.
- Tripo: **체스맨 3D 모델** (사용자 결정 2026-12-09). Codex 기준 그림 → `npm run tripo` → GLB → `tools/render-pieces.html`로 렌더해 필드 말 그림(`chessman-piece`)을 만듭니다. 절차는 [art/STYLE_GUIDE.md](art/STYLE_GUIDE.md) 6절.
  - API 키는 사용자가 `.env.local`에 `TRIPO_API_KEY=...`로 넣습니다 (git 제외). Claude는 키를 입력하거나 문서에 쓰지 않습니다.
  - 유료(모델 1개 약 0.30달러)이므로 여러 개를 한꺼번에 만들기 전에 사용자에게 개수와 예상 비용을 알립니다.
- 개발 중 임시 표시는 코드로 그린 단색 도형과 텍스트 플레이스홀더만 허용합니다.

## 이미지가 필요할 때

1. `art/manifest.json`에 항목을 추가합니다. (`status: "requested"`, 형식은 [AGENTS.md](AGENTS.md))
2. 코드는 manifest의 `id`로 에셋을 찾고, 파일이 없으면 플레이스홀더로 대체합니다.
3. 아트 요청 이슈를 만듭니다.
   ```
   gh issue create --label codex-art --title "[art] <요약>" --body "manifest id: <id 목록>"
   ```
4. `codex-art` 라벨이 붙으면 GitHub Actions가 Codex를 실행합니다 (`OPENAI_API_KEY` 시크릿이 있을 때). 없으면 사용자가 Codex 앱/클라우드에서 처리합니다.
5. Codex PR이 올라오면 이미지 경로와 manifest 상태를 확인하고 코드에 연결합니다.

## 기술 스택 (확정)

- TypeScript + Vite + Phaser 3 (브라우저, 데스크톱·모바일 공용). Node 22.
- 화면: **모바일 가로 1280×720 기준** (Scale.FIT). 버튼 높이 44px 이상, 글자 15px 이상, 마우스 올리기(hover)에 기대지 않고 누르기로 동작. 모바일 웹(PWA) 먼저, 앱 포장은 나중 (사용자 결정 2026-12-10).
- 게임 규칙은 렌더링과 분리된 순수 TS 모듈 `src/rules/` (시드 고정 난수, Vitest 테스트). 이 폴더에서는 Phaser·DOM을 import하지 않습니다.
- 검증: `npm run typecheck`, `npm test`, `npm run build`. GitHub Actions `ci.yml`이 push마다 실행합니다. 사용자 PC에는 Node.js LTS(26.x, `C:\Program Files\nodejs`)가 설치돼 있어 로컬에서도 실행할 수 있습니다. 새로 연 셸에 PATH가 없으면 그 경로를 앞에 붙입니다.
- 배포: 미정. 저장소가 private이라 GitHub Pages를 쓰려면 유료 플랜이나 공개 전환이 필요합니다 (사용자 결정 대기).
- 온라인 멀티플레이는 2단계 (WebSocket 서버)

## 작업 규칙

- 커밋 메시지 prefix: `feat` `fix` `docs` `art` `chore` `test`. 한국어 본문 가능.
- 규칙 엔진 변경에는 테스트를 함께 추가합니다.
- 비밀 값(API 키 등)을 코드나 문서에 쓰지 않습니다.
