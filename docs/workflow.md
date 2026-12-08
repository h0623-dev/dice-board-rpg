# 협업 흐름: Claude ↔ Codex ↔ GitHub

## 1. 역할

- **Claude** (Claude Code 클라우드 세션): 코드·문서 작성, 이미지가 필요하면 `art/manifest.json`에 요청을 쓰고 `codex-art` 라벨 이슈를 만듭니다.
- **Codex**: `AGENTS.md` 지침에 따라 manifest의 요청을 `$imagegen`(built-in `image_gen`)으로 그려 `assets/images/`에 넣고 PR을 엽니다.
- **GitHub**: 저장소, 아트 요청 이슈, PR, Actions.

## 2. Codex로 그림 그리는 3가지 경로

| 경로 | 필요한 것 | 장점 | 상태 |
| --- | --- | --- | --- |
| A. Codex 앱/CLI (PC) | ChatGPT 로그인한 Codex 앱 또는 CLI | built-in `image_gen` 사용, 가장 확실 | 권장 |
| B. Codex 클라우드 | chatgpt.com/codex 에 GitHub 연결 | PC 없이 웹에서 작업 → PR | 사용자 연결 필요 |
| C. GitHub Actions 자동화 | 저장소 시크릿 `OPENAI_API_KEY` | 이슈에 라벨만 달면 자동 생성 → PR | 첫 실행으로 검증 필요 |

### A. Codex 앱 / CLI

1. 저장소를 내려받은 폴더에서 Codex를 엽니다.
2. 이렇게 지시합니다:
   ```
   AGENTS.md 지침대로 art/manifest.json 의 requested 항목을 $imagegen 으로 생성하고 PR 올려줘
   ```

### B. Codex 클라우드 (chatgpt.com/codex)

1. https://chatgpt.com/codex 접속 → 로그인 → **Connect to GitHub** → 이 저장소에 ChatGPT Codex Connector 앱 설치(저장소 선택).
2. Environments에서 이 저장소로 환경을 만듭니다.
3. 새 작업에 A와 같은 문장을 입력 → 결과를 PR로 생성.
4. PR 댓글에서 `@codex <지시>`로 이어서 요청할 수 있습니다.

> Codex 클라우드에서 built-in 이미지 생성이 안 되면 A 또는 C 경로를 씁니다.

### C. GitHub Actions 자동화 (`.github/workflows/codex-art.yml`)

1. OpenAI API 키를 저장소 시크릿으로 등록합니다 (본인이 직접 입력):
   ```
   gh secret set OPENAI_API_KEY --repo <owner>/<repo>
   ```
   또는 GitHub 저장소 → Settings → Secrets and variables → Actions → New repository secret.
2. 실행 방법 (둘 중 하나)
   - 이슈에 `codex-art` 라벨 달기 (아트 요청 양식을 쓰면 자동으로 붙음)
   - Actions 탭 → **Codex Art** → Run workflow (특정 id만 지정 가능)
3. 워크플로가 Codex를 실행해 이미지를 만들고 `codex/art-<실행번호>` 브랜치를 올립니다.
   - PR 자동 생성은 저장소 설정 "Allow GitHub Actions to create and approve pull requests"가 켜져 있어야 합니다. 꺼져 있으면 이슈에 비교 링크를 댓글로 남깁니다.
4. API 사용량은 OpenAI 계정에 과금됩니다.

## 3. Claude 쪽 요청 방법

```bash
# 1) art/manifest.json 에 항목 추가 (status: "requested")
# 2) 커밋·푸시 후 이슈 생성
gh issue create --label codex-art --title "[art] 영웅 초상화 3종" --body "manifest id: hero-a, hero-b, hero-c"
```

## 4. Claude 클라우드에서 이어서 개발하기

1. https://github.com/apps/claude 에서 Claude GitHub 앱을 이 저장소에 설치합니다.
2. https://claude.ai/code 에서 이 저장소를 선택해 새 세션을 엽니다.
3. 첫 메시지 예: "CLAUDE.md 읽고, 기획안 N안으로 M0부터 시작해줘"
