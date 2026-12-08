# CLAUDE.md — Claude 작업 지침

## 프로젝트

- 웹 기반 2~8인 주사위 보드게임. 레퍼런스는 2001년 소프트맥스 「주사위의 잔영」. 기획서는 [docs/game-design.md](docs/game-design.md).
- **규칙과 수치는 원작을 그대로 따릅니다** (사용자 요청). 단, 게임 제목, 캐릭터, 세계관 고유명사, 아이템 이름, 아트, 음악, UI 모양, 맵 배치를 그대로 옮기지 않습니다 (화면의 정보 배치 순서는 참고 가능). 기준은 [docs/reference-analysis.md](docs/reference-analysis.md).
- 현재 단계: 시안 5종([docs/proposals.md](docs/proposals.md)) 중 사용자 선택 대기. 1차 기획안(하늘섬·픽셀 로그라이트 등)은 원작과 너무 달라 폐기됨. **선택 전에는 게임 코드를 쓰지 않습니다.**
- 사용자와는 한국어로 소통합니다.

## 역할 분담

- Claude: 기획 문서, 게임 코드, 테스트, 아트 요청서.
- Codex: **모든 이미지.** Claude는 PNG/JPG/WebP 아트나 일러스트 SVG를 만들지 않습니다.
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

## 기술 스택 (기획안 선택 후 확정)

- TypeScript + Vite + Phaser 3 (브라우저, 데스크톱·모바일 공용)
- 게임 규칙은 렌더링과 분리된 순수 TS 모듈 (시드 고정 난수, Vitest 테스트)
- 배포: GitHub Pages (Actions)
- 온라인 멀티플레이는 2단계 (WebSocket 서버)

## 작업 규칙

- 커밋 메시지 prefix: `feat` `fix` `docs` `art` `chore` `test`. 한국어 본문 가능.
- 규칙 엔진 변경에는 테스트를 함께 추가합니다.
- 비밀 값(API 키 등)을 코드나 문서에 쓰지 않습니다.
