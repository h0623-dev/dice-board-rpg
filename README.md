# 굴려라 기사단 — 등불 전쟁 연대기

(2026-12-15 게임 이름 확정. 예전 가제 「Dice Board RPG」·「다이스 소환사」. 저장소 이름 `dice-board-rpg`는 그대로)

2~6인(개인전, 팀전 2:2·3:3)이 체스맨(소환한 캐릭터)을 최대 3명씩 한 팀으로 묶어 주사위로 전투하며 도착점을 먼저 밟는 **웹 기반 주사위 보드게임**.

**▶ 바로 해 보기: https://h0623-dev.github.io/dice-board-rpg/** (휴대폰 세로 화면 기준, 홈 화면에 추가하면 앱처럼 열림. `main`에 올라갈 때마다 테스트를 통과하면 자동으로 새로 배포됩니다)

- 레퍼런스: 2001년 소프트맥스 「주사위의 잔영」 — **규칙과 수치는 원작 그대로** 옮기고, 제목·캐릭터·아이템과 맵 이름·그림·음악·UI 모양은 모두 새로 만듭니다. ([docs/reference-analysis.md](docs/reference-analysis.md))
- 기획서: [docs/game-design.md](docs/game-design.md)
- 현재 단계: **시안 B「HD 리마스터」 확정**, 규칙 엔진·필드·전투 화면·봇 완성, 온라인 대전(클라우드플레어 서버, [docs/online-server.md](docs/online-server.md))·오늘의 도전 순위표·판 다시보기 공유까지 구현. 진행 상황은 기획서 20절 → 시안 비교: [docs/proposals.md](docs/proposals.md) ([화면 목업](docs/proposals.html))
- 이어서 개발하는 Claude는 [docs/handoff.md](docs/handoff.md) (인수인계)를 먼저 읽습니다.

## 역할 분담

| 담당 | 하는 일 | 지침 파일 |
| --- | --- | --- |
| Claude (Claude Code, 클라우드) | 기획 문서, 게임 코드, 테스트, 아트 요청서 | [CLAUDE.md](CLAUDE.md) |
| Codex (OpenAI) | 게임에 들어가는 **모든 이미지** | [AGENTS.md](AGENTS.md) |
| GitHub | 저장소, 이슈(아트 요청), PR, Actions | [docs/workflow.md](docs/workflow.md) |

## 아트 파이프라인 한눈에 보기

```
Claude ──(art/manifest.json 항목 추가 + codex-art 라벨 이슈)──▶ GitHub
                                                              │
                         ┌────────────────────────────────────┤
                         ▼                                    ▼
            Codex 앱/CLI/클라우드 (ChatGPT 로그인)     GitHub Actions: codex-art.yml
            "아트 요청 처리해줘"                        (OPENAI_API_KEY 시크릿 필요)
                         │                                    │
                         └──────────▶ assets/images/*.png + manifest 상태 갱신 ──▶ PR
```

자세한 설정·사용법: [docs/workflow.md](docs/workflow.md)

## 폴더 구조

```
AGENTS.md              Codex 지침 (아트 담당)
CLAUDE.md              Claude 지침 (개발 담당)
art/
  manifest.json        이미지 요청 목록 (Claude 작성 → Codex 처리)
  STYLE_GUIDE.md       공통 아트 규칙
assets/images/         Codex가 생성한 이미지
docs/
  game-design.md       기획서 (원작 규칙 + 개선점)
  proposals.md         시안 5종 (그림·화면 방향)
  proposals.html       시안 화면 목업과 전투 규칙 체험
  reference-analysis.md 원작 조사 (규칙·수치·출처)
  workflow.md          Claude ↔ Codex ↔ GitHub 협업 흐름
src/
  rules/               규칙 엔진 (렌더링과 분리된 순수 TS)
  game/                Phaser 화면
  main.ts              게임 시작점
tests/                 규칙 엔진 테스트 (Vitest)
.github/
  ISSUE_TEMPLATE/art-request.yml   아트 요청 이슈 양식
  workflows/ci.yml                 타입 검사·테스트·빌드
  workflows/codex-art.yml          Codex 자동 이미지 생성 워크플로
```

## 개발 명령 (Node 22)

```
npm install
npm run dev        # 개발 서버
npm run codex-art -- list   # Codex가 그릴 그림 목록 (그리기: -- <id> 또는 -- --all)
npm test           # 규칙 엔진 테스트
npm run typecheck  # 타입 검사
npm run build      # dist/ 빌드
npm run sim -- --seed 7 --players 4   # 텍스트로 한 판 시뮬레이션
npm run tripo -- balance             # Tripo 크레딧 잔액 (체스맨 3D 모델)
npm run tripo -- model <id> --dry-run # 3D 모델 만들기 (--dry-run 빼면 실제 요금)
```

체스맨 말 그림은 지금 Codex가 2D로 그립니다 (`npm run codex-art`). Tripo 3D 렌더는 보류 중이며, 다시 쓸 때는 `npm run dev` 후 http://localhost:5173/tools/render-pieces.html (절차는 [art/STYLE_GUIDE.md](art/STYLE_GUIDE.md) 6절).

휴대폰에서 해 보기: 배포 주소(위)를 열면 됩니다. 아직 올리지 않은 수정을 보려면 PC와 휴대폰을 같은 와이파이에 두고 `npm run dev -- --host` 를 실행한 뒤, 터미널에 나오는 Network 주소(예: http://192.168.0.10:5173)를 휴대폰 브라우저에서 엽니다. 세로로 들고 합니다.

## 진행 상황

| 단계 | 내용 | 상태 |
| --- | --- | --- |
| M0 | 프로젝트 세팅, CI | 완료. 로컬에서 타입 검사·테스트 39개·빌드 통과, 타이틀 화면 실행 확인. GitHub Actions는 계정 결제 문제로 아직 미실행 |
| M1 | 규칙 엔진 | 턴 진행·맵 이동(갈림길·관문·후퇴)·칸 효과·전투 카드·아이템 21종·어빌리티 지속·합류·봇·텍스트 시뮬레이션(`npm run sim -- --seed 7 --players 4`) 완료, 테스트 78개 통과. 남은 것: 새로 정한 세부 규칙을 기획서에 [제안]으로 정리 |
| M2 | 필드·전투 화면 | 1차 완료: 판(ㄹ자 배치), 말·수문장·폭탄, 플레이어 목록·체스맨 게이지·손패, 행동 버튼(주사위·어빌리티·카드·합류·갈림길·공격·전투 카드), 전투 창(주사위 연출), 결과 화면. 모드: 봇 3명과 대전 / 한 PC 4인 / 봇끼리 구경. 그림은 manifest에 파일이 생기면 자동 적용, 없으면 임시 도형 |
| M2+ | 모바일·캐릭터 | 모바일 가로 화면용 큰 버튼·글자, 판 아래 한 줄 알림 + 기록 창, 내 체스맨을 누르면 상세, 카드를 누르면 설명. 체스맨 도감 18종(능력치·어빌리티·소환수치). 홈 화면 추가(PWA)용 manifest, 세로로 들면 돌려 달라는 안내 (2026-12-11부터는 세로 화면 기준으로 새로 짬) |
| 아트 | Codex 파일럿 14종 | [이슈 #1](https://github.com/h0623-dev/dice-board-rpg/issues/1) 요청됨 |
| 아트 | 체스맨 18종 카드·기준 그림 + 앱 아이콘 (31장) | [이슈 #2](https://github.com/h0623-dev/dice-board-rpg/issues/2) 요청됨. 3D 모델·말 그림 16종은 기준 그림이 나온 뒤 Tripo로 |
