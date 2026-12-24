# 코드 법정 (가칭)

코드가 정말 그렇게 동작하는지, **증언 속 모순을 반례·실행 결과·명세로 반박**하며 배우는 재판형 학습 앱입니다.

**바로 해 보기: https://mal-mi-jal.github.io/code-court-app/** (설치 없이 브라우저에서, 휴대폰도 됨)

- 지금 열린 코스: Java 6챕터 + Python 3챕터, 사건 45개 (보스 9개 포함)
- 증거 속 실행 결과 187건은 전부 JDK 21 / Python 3.14로 실제로 돌려서 확인한 값입니다 (CI에서도 매번 다시 돌림)
- 느와르 법정 화면, 효과음과 배경 음악은 음악 파일 없이 CSS·SVG·Web Audio로 직접 만들었습니다 (`js/fx.js`). 주요 인물 4명의 그림은 AI(Gemini)로 생성한 뒤 배경을 지워 넣었고, 나머지 의뢰인은 SVG 실루엣입니다
- AI 코딩 도구(Claude Code)와 함께 만들었고, 사건 내용은 실행 결과와 자동 검사로 검증합니다
- 의견은 [구글 폼](https://forms.gle/Ym5zNLmMVWrHjkL76)으로 받아요 (익명)
- 방문 수와 사건 시작·해결 수만 [GoatCounter](https://www.goatcounter.com)로 익명으로 셉니다. 쿠키를 쓰지 않고 개인 정보를 저장하지 않아요. 진행 기록은 브라우저 안(localStorage)에만 있어요

- 기본 코스: 언어별(Java 먼저) 단계형 사건 세트. 실행 결과는 제작할 때 실제로 돌려서 검증합니다
- 커스텀 재판 (예정): 공부 자료를 올리면 AI가 그 자료를 근거로 재판을 만들어 줍니다
- 웹앱(PWA) 먼저, 같은 코드로 안드로이드 앱

## 구조

```
index.html, css/app.css   화면 뼈대와 스타일
js/core.js                엔진 순수 로직 (판정·신뢰도·조합·선택지). 브라우저와 Node가 같이 쓴다
js/ui.js                  화면. 판정은 core.js에 맡긴다
js/fx.js                  연출: 합성 효과음·배경 음악(Web Audio), 등장인물(그림이 없으면 SVG 실루엣)과 표정
img/                      주요 인물 4명의 표정 그림 11장 (AI 생성, WebP)
js/ads.js                 광고 연결부 (보상형: 끝까지 본 경우만 보상). 앱에선 AdMob, 웹엔 없음, #dev는 가짜 광고
js/validate.js            사건팩 검증 규칙 (브라우저 편집기와 CI가 같이 쓴다)
packs-src/*.js            사건 원고 (사람이 쓰는 곳). npm run build → packs/<id>.json
packs/index.json          코스 목록 (chapter = 배우는 순서, topic = 배지에 보일 주제)
packs-src/_helpers.js     원고 공용 도우미 (ev / runEv / spec). _로 시작하는 원고는 팩으로 빌드하지 않는다
packs/java-basics.json    Java 1챕터 기초 법정 (사건 4개 + 보스)
packs/java-collections.json  Java 2챕터 컬렉션 법정 (사건 4개 + 보스)
packs/java-objects.json      Java 3챕터 객체·예외 법정 (사건 4개 + 보스)
packs/java-streams.json      Java 4챕터 스트림 법정 (사건 4개 + 보스)
packs/java-numbers.json      Java 5챕터 숫자·날짜 법정 (사건 4개 + 보스)
packs/java-concurrency.json  Java 6챕터 동시성 법정 (사건 4개 + 보스. 증거는 매번 같은 출력이 나오게 짬)
packs/python-basics.json     Python 1챕터 기초 법정 (사건 4개 + 보스)
packs/python-collections.json  Python 2챕터 컬렉션 법정 (사건 4개 + 보스)
packs/python-functions.json  Python 3챕터 함수·객체 법정 (사건 4개 + 보스)
packs/_test/              엔진 회귀 테스트용 팩 (#dev에서만 보임)
tools/build-packs.js      원고 → JSON (--check: 빌드 결과가 커밋된 파일과 같은지)
tools/validate.js         node tools/validate.js <팩>
tools/autoplay.js         node tools/autoplay.js <팩>  — 화면 없이 사건을 끝까지 풀어 본다
tools/verify-run.js       증거 속 코드를 JDK·Python으로 실제 실행해 출력이 사건과 같은지 확인
docs/case-format.md       사건팩 형식 (code-court/v1)
```

## 실행

```bash
npm run build          # 원고(packs-src) → 팩 JSON
npm run check          # 문법 + 빌드 최신 여부 + 팩 검증 + 자동 플레이 + 실행 검증 (JDK 21, Python 3.14 필요)
python -m http.server 5173   # 그다음 http://127.0.0.1:5173 (개발용 팩은 #dev)
```

`fetch`로 팩을 불러오기 때문에 `file://`로 열면 동작하지 않습니다. 로컬 서버로 여세요.

## 웹앱(PWA)

- `manifest.webmanifest` + `icons/`: 휴대폰에서 "홈 화면에 추가"하면 앱처럼 열린다 (아이콘은 도형으로 직접 그림)
- `sw.js`: 네트워크 우선. 온라인이면 항상 최신 파일을 받아 캐시에 넣고, 오프라인이면 캐시로 연다 (한 번 연 코스는 오프라인 플레이 가능)
- 파일을 바꾸면: `index.html`의 `?v=` 숫자와 `sw.js`의 `SHELL` 목록을 같이 올리고, 목록이 바뀌면 `VERSION`도 올린다
- 선택지는 화면에 그릴 때마다 순서를 섞는다. 증언 정답 줄이 한 자리에 몰리면 검증기가 경고한다
- 법정 기록의 증거는 사건마다 정해진 순서로 섞는다 (받은 순서대로면 정답 자리가 보인다)
- 정답 선택지가 오답보다 20% 넘게 길거나, 팩의 절반 넘게 정답이 가장 길면 검증기가 경고한다

## 챕터와 난이도

챕터는 배우는 순서(주제)이고, 난이도는 챕터 안에서 1화 → 보스로 올라간다. 뒤 챕터일수록 힌트를 줄인다.

| 챕터 | 조합 안내 | 추궁 대사 |
|---|---|---|
| 1 | 조합할 증거 두 개를 알려 준다 | "…해 본 기록이 있다"로 증거를 가리킨다 |
| 2 | 증거 하나만 알려 준다 | 의심만 하고 증거는 가리키지 않는다 |
| 3~ | 밝힐 목표만 말한다 | 짧은 의심 한마디 |

신뢰도가 바닥나면 "다시 하기"(이 장면 처음부터) 또는 앱에서 "광고 보고 이어하기"(그 자리에서 신뢰도 1칸).
