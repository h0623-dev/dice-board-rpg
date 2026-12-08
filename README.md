# Dice Board RPG (가제)

2~4인이 영웅 파티를 이끌고 주사위로 던전을 돌파하는 **웹 기반 주사위 보드 RPG**.

- 장르 레퍼런스: 2001년 소프트맥스 「주사위의 잔영」 — **장르와 메커니즘만 참고**하고, 이름·캐릭터·세계관·아트·UI는 모두 새로 만듭니다. ([docs/reference-analysis.md](docs/reference-analysis.md))
- 현재 단계: **기획안 5종 중 선택 대기** → [docs/proposals.md](docs/proposals.md) (화면 시안: [docs/proposals.html](docs/proposals.html))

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
  proposals.md         기획안 5종
  reference-analysis.md 레퍼런스 분석과 IP 가이드
  workflow.md          Claude ↔ Codex ↔ GitHub 협업 흐름
.github/
  ISSUE_TEMPLATE/art-request.yml   아트 요청 이슈 양식
  workflows/codex-art.yml          Codex 자동 이미지 생성 워크플로
```
