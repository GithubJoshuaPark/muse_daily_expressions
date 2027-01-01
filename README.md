# muse_daily_expressions

Daily expression multi language learning service made by muse agent, directed by Joshua, muse user.

## 서비스 소개

**English, Japanese & Chinese Cards** — 영어·일본어·중국어 일상 표현을 카드 한 장씩 듣고 따라 말하며 익히는 다국어 학습 서비스입니다.

- 영어 표현 116장, 일본어 문장 93장, 중국어 문장 32장 (2027-01-02 기준, 중국어는 간체자+병음)
- 1차 콘텐츠 목표: 영어 500개, 일본어 500개
- 매일 아침 오늘의 성경 구절을 현대 일상 구어체로 각색한 영어·일본어·중국어 표현이 한 장씩 추가됩니다
- 카드마다 신경망 음성(MP3) 듣기(앞면 문장은 남자 목소리, 뒷면 예문은 여성 목소리), 재생 속도 조절(×0.7 / ×1 / ×1.2), 예문 듣기 시 자동 뒤집기
- 비슷한 표현을 유사도(%) 순으로 보여주는 wheel picker
- 토큰화 검색, 즐겨찾기, 알아요/진도, 출처 표시, 복사, 글자 크기·테마, 카드 딥링크
- IndexedDB에 마지막 언어·카드 위치·설정을 저장해 다시 열면 보던 자리에서 이어서 시작

## 공개 URL · Page URL

- 공개 링크 (muse.ai): https://muse.ai/s/english-japanese-cards-xdxk70x0xokimjf/GdAxVuHftjMFVLxAfUXfY8JnuhJimvc4_SEN1sEc5JQ
- GitHub Pages: https://githubjoshuapark.github.io/muse_daily_expressions/
- 저장소: https://github.com/GithubJoshuaPark/muse_daily_expressions
- 카드 딥링크 예시: https://githubjoshuapark.github.io/muse_daily_expressions/?lang=ja&card=35 (중국어: ?lang=ch&card=1)

## 기술 스택

| 영역 | 기술 |
|---|---|
| 프론트엔드 | React 19 + Vite 8 (컴포넌트 분리: 카드·토글·wheel picker·검색·퀴즈·목록 등, 소스는 `react/` 폴더) |
| 빌드 | `react/`에서 `npm run build` → `dist/` 결과물을 저장소 루트에 배포 (상대경로 base `./`) |
| 콘텐츠 데이터 | 루트 `daily-expressions.json`을 실행 시 fetch (표현·뜻·설명·예문·로마자/병음·출처·토큰·유사도·음성 경로). 카드 추가는 JSON + MP3만 갱신하면 되고 재빌드 불필요 |
| 음성 | 사전 생성 신경망 TTS MP3 (`audio/{en\|ja\|ch}-{번호}-{main\|ex}.mp3`, 상대경로 참조) |
| 음성 캐시 | Cache Storage (cache-first), 현재/다음 카드 preload, 실패 시 Web Speech API 폴백 |
| 상태 저장 | IndexedDB (마지막 위치·설정·즐겨찾기·알아요·본 카드), localStorage 폴백 |
| 검색 | 표현·예문·설명·한글 뜻·로마자/병음 토큰화 인덱스 (한자 바이그램 포함) |
| 유사도 | TF-IDF 코사인 유사도 (전 카드 대상, 상위 5개 저장) |
| 효과음 | Web Audio API 합성 페이지 넘김 소리 (iOS AudioContext 잠금 해제 포함) |
| 배포 | muse.ai 공개 링크 + GitHub Pages (main 브랜치 루트) |
| 자동화 | 매일 07:00 KST 에이전트 작업 (구절 조회 → 구어체 각색 → 카드·음성 추가) |

## Daily Expression ERD

```mermaid
erDiagram
    DAILY_EXPRESSION ||--o{ CARD : "매일 추가"
    CARD ||--|| AUDIO_FILE : "문장 음성"
    CARD }o--o{ CARD : "코사인 유사도 상위 5"
    CARD ||--o{ TOKEN : "토큰화 인덱스"
    USER_STATE ||--o{ CARD : "즐겨찾기·알아요·본 카드"

    DAILY_EXPRESSION {
        date date "날짜"
        string verse "성경 구절"
        string source "출처"
    }
    CARD {
        string lang "en, ja 또는 ch"
        int number "카드 번호"
        string expression "표현·문장"
        string meaning "뜻"
        string korean "한글 뜻"
        string explanation "쉬운 설명"
        string example "예문"
        string romaji "로마자 (일본어) / 병음 (중국어)"
        string source "출처"
    }
    AUDIO_FILE {
        string path "audio 파일 상대경로"
        string voice "앞면 main 남자(영어·일본어 도쿄·중국) / 뒷면 ex 여성(영어·일본어 도쿄·중국)"
    }
    TOKEN {
        string token "정규화된 토큰"
    }
    USER_STATE {
        string last_lang "마지막 언어"
        int last_card "언어별 마지막 카드 위치"
        float speed "재생 속도"
        string font_size "글자 크기"
        string theme "테마"
        datetime last_visit "마지막 방문"
    }
```

## 구조

```
muse_daily_expressions/
├── index.html              # Vite 빌드 결과물 (배포본)
├── assets/                 # 빌드된 JS/CSS + 매니페스트·아이콘·공유 썸네일(숫자 없음)
├── daily-expressions.json  # 카드 콘텐츠 (매일 이 파일 + audio/만 갱신)
├── audio/                  # 신경망 MP3 (en/ja/ch × main/ex)
├── README.md
└── react/                  # React + Vite 소스
    ├── index.html          # 소스 진입점 (OG 메타·PWA·테마 선적용)
    ├── package.json        # react 19, vite 8
    ├── vite.config.js      # base './' (GitHub Pages 하위 경로)
    ├── public/             # 빌드 시 루트로 복사 (JSON·썸네일·아이콘)
    └── src/
        ├── App.jsx         # 상태·복원·재생·메뉴 액션
        ├── components/     # TopBar·FlashCard·WheelPicker·Dock·Tracker·
        │                   # SearchPanel·ListPanel·QuizPanel·InstallSheet
        └── lib/            # cards·search·similarity·storage(IndexedDB)·
                            # audio(캐시·폴백)·flipSound
```

## 수정이력

| 날짜 | 내용 |
|---|---|
| 2026-12-21 | 영어·일본어 카드 통합 앱 제작 (영어 54, 일본어 31), 신경망 MP3 + 캐시 적용 |
| 2026-12-24 | 영어 57·일본어 34로 합본, 재생 속도 옵션, 토큰화 검색 |
| 2026-12-24 | `daily-expressions.json` 콘텐츠 분리, 코사인 유사도 wheel picker |
| 2026-12-24 | HUD·wheel 축소, 카드 앞/뒷면 구분, 페이지 넘김 소리, 아래 도크 극단적 단순화 |
| 2026-12-24 | 예문 음성 재생 시 카드 자동 뒤집기 |
| 2026-12-24 | 개선안 1~6 적용: 출처, 즐겨찾기, 알아요/진도, 복사, 글자 크기·테마, 딥링크·홈 화면 추가 |
| 2026-12-24 | muse.ai 공개 링크 개설 |
| 2026-12-24 | GitHub 저장소 `muse_daily_expressions` 업로드, GitHub Pages 배포 |
| 2026-12-24 | MP3를 `audio/` 폴더로 이동, 소스 상대경로 참조로 변경 |
| 2026-12-24 | IndexedDB 상태 저장·복원 (다시 열면 보던 자리에서 시작) |
| 2026-12-24 | 1차 콘텐츠 목표 설정: 영어 500개, 일본어 500개 |
| 2026-12-25 | 요한계시록 3:20 구어체 카드 추가 (영어 58·일본어 35), 신경망 MP3 4개 추가 |
| 2026-12-26 | 요한일서 5:13 구어체 카드 추가 (영어 59·일본어 36), html/css/js 분리, 복사 버튼·점박이 뒷면·EN/JP 토글·진도 tracker·예문 스크롤 개선 |
| 2026-12-26 | DailyEnglishExpress 가져오기 첫 배치 100장 등록 (영어 +50 → 109, 일본어 +50 → 86), 신경망 MP3 200개 추가, 토큰화·코사인 유사도 전체 재계산 |
| 2026-12-26 | 앞면 문장 듣기(main) 195개를 남자 목소리로 교체(영어 남자 속도 85, 일본어 도쿄 남자 속도 80), 뒷면 예문(ex) 여성 목소리 유지, 음성 캐시 v2로 올려 옛 캐시 정리 |
| 2026-12-26 | 중국어(CH) 콘텐츠 확장: 일상 표현 20장(간체자+병음·한글 뜻·설명·예문), EN/JP/CH 토글·?lang=ch 딥링크·검색 범위, 신경망 MP3 40개(앞면 중국 남자·뒷면 중국 여성, 속도 80), 토큰화·코사인 유사도 전체 재계산(215장), 공유 썸네일 109/86/20 |
| 2026-12-26 | 요한일서 5:13 중국어 카드 추가 (중국어 21장), 신경망 MP3 2개 추가(앞면 중국 남자·뒷면 중국 여성), 토큰화·코사인 유사도 전체 재계산(216장) |
| 2026-12-26 | GitHub 소스를 Vanilla JS에서 React 19 + Vite 8로 전환 (컴포넌트 분리, 기능·상태 키·음성 캐시 v2 그대로 유지), 카드 데이터는 루트 `daily-expressions.json` 실행 시 fetch로 분리해 매일 추가 시 재빌드 불필요, 공유 썸네일 숫자 제거 |
| 2026-12-26 | PWA 강화: manifest(아이콘 192·512·maskable, standalone, lang·설명), service worker(앱 셸·카드 데이터 캐시로 오프라인 공부, 음성 캐시와 분리, 옛 캐시 자동 정리), 홈 화면 추가 안내에 설치 버튼·오프라인 안내 |
| 2026-12-26 | IndexedDB 보강: 사용자 상태 스냅샷(언어·순서·위치·즐겨찾기·본 카드·알아요·속도·글자 크기·테마·페이지 소리·마지막 방문) + 카드 데이터 백업, 영구 저장 요청, localStorage 폴백 유지 |
| 2026-12-26 | 그룹 Shuffle: G1 Unseen·G2 Seen·G3 알아요 각 그룹 Fisher-Yates 후 G1+G2+G3 노출, 언어 독립 모듈(groupShuffle.js)로 분리해 언어팩 추가 시 재사용, 순서 IndexedDB 저장 |
| 2026-12-26 | 공유하기 버튼 추가: 더보기 메뉴에서 navigator.share로 제목·설명·현재 카드 딥링크 공유, 미지원 시 링크 복사+토스트 폴백. 이 카드 링크 복사와 공유 모두 쿼리가 아닌 전체 URL 복사 |
| 2026-12-26 | PWA 업데이트 반영: 빌드마다 service worker 버전 id(빌드 시간) 자동 주입, 로딩 시 버전 체크·업데이트 확인, 새 버전 감지 시 화면 중앙 "Updating..." 토스트 후 자동 새로고침으로 변경내역 반영, 홈 화면 아이콘 재진입 시에도 재확인 |
| 2026-12-26 | 공유 썸네일 숫자 없는 3색 스트라이프로 교체(og:image 버전 쿼리로 캐시 우회), 앱 아이콘 세트(192·512·maskable·apple 180·favicon 32)를 썸네일 3색 스트라이프(E·日·中) 디자인으로 교체 |
| 2026-12-26 | 긴급 버그 수정: EN에서 JP/CH 전환 시 화면이 비던 문제 수정 — 퀴즈 패널이 EN 인덱스로 계산한 pool을 언어 전환 후에도 재사용해 JP/CH 카드 범위를 벗어나던 것이 원인, 언어별 재계산·재마운트와 범위 가드 추가 |
| 2026-12-26 | 낙엽 밟는 소리 중국어 카드 추가 (중국어 22장, 我喜欢踩落叶的沙沙声。), 신경망 MP3 2개 추가(앞면 중국 남자·뒷면 중국 여성, 속도 80), 토큰화·코사인 유사도 전체 재계산(217장) |
| 2026-12-26 | 万事开头难 중국어 카드 추가 (중국어 23장, 刚开始学的时候确实挺难的，万事开头难嘛。), 신경망 MP3 2개 추가(앞면 중국 남자·뒷면 중국 여성, 속도 80), 토큰화·코사인 유사도 전체 재계산(218장) |
| 2026-12-26 | 三分钟热度·一下子 중국어 카드 2장 추가 (중국어 25장), 신경망 MP3 4개 추가(앞면 중국 남자·뒷면 중국 여성, 속도 80), 토큰화·코사인 유사도 전체 재계산(220장) |
| 2026-12-26 | 전 카드(220장) 문법·한자 section 추가: 카드 뒷면 예문 위에 문법 설명(쉬운 한국어 1~3문장) 전 언어, 일본어·중국어 카드는 한자 뜻(훈음·읽는 법/병음) 함께 표시, 토큰화·코사인 유사도에 문법·한자 포함해 재계산 |
| 2026-12-26 | 중국어 카드 22~25 출처 문구 다듬기 (플랫폼명 제거, "일상 표현 · ..."으로 통일) |
| 2026-12-27 | 요한복음 5:24 구어체 카드 추가 (영어 110·일본어 87·중국어 26, 총 223장), 신경망 MP3 6개 추가(앞면 남자·뒷면 여성), 문법·한자 포함, 토큰화·코사인 유사도 전체 재계산 |
| 2026-12-27 | 더보기 메뉴 Shuffle 항목 이름 변경 ("카드 섞기" → "Shuffle · 카드 섞기", 즐겨찾기만 보기 아래·페이지 소리 위 유지), 눌렀을 때 그룹 셔플(G1 Unseen·G2 Seen·G3 알아요) 적용 후 "Shuffle 완료" 토스트 표시 |
| 2026-12-28 | 고린도전서 3:16 구어체 카드 추가 (영어 111·일본어 88·중국어 27, 총 226장), 신경망 MP3 6개 추가(앞면 남자·뒷면 여성), 문법·한자 포함, 토큰화·코사인 유사도 전체 재계산 |
| 2026-12-29 | 고린도전서 2:12 구어체 카드 추가 (영어 112·일본어 89·중국어 28, 총 229장), 신경망 MP3 6개 추가(앞면 남자·뒷면 여성), 문법·한자 포함, 토큰화·코사인 유사도 전체 재계산 |
| 2026-12-30 | 이사야 41:10 구어체 카드 추가 (영어 113·일본어 90·중국어 29, 총 232장), 신경망 MP3 6개 추가(앞면 남자·뒷면 여성), 문법·한자 포함, 토큰화·코사인 유사도 전체 재계산 |
| 2026-12-31 | 빌립보서 4:13 구어체 카드 추가 (영어 114·일본어 91·중국어 30, 총 235장), 신경망 MP3 6개 추가(앞면 남자·뒷면 여성), 문법·한자 포함, 토큰화·코사인 유사도 전체 재계산 |
| 2027-01-01 | 예레미야애가 3:22-23 구어체 카드 추가 (영어 115·일본어 92·중국어 31, 총 238장), 신경망 MP3 6개 추가(앞면 남자·뒷면 여성), 문법·한자 포함, 토큰화·코사인 유사도 전체 재계산 |
| 2027-01-02 | 민수기 23:19 구어체 카드 추가 (영어 116·일본어 93·중국어 32, 총 241장), 신경망 MP3 6개 추가(앞면 남자·뒷면 여성), 문법·한자 포함, 토큰화·코사인 유사도 전체 재계산 |
