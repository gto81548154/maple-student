# 교직원용 시험 단어 선별 서버 변경분

이 폴더는 maple-sync 전용이다. 학생앱의 공개 폴더로 복사하지 않는다. 클로드 검토와 원장 승인 전에는 운영 등록·병합·배포를 하지 않는다. 운영 서버 원문, 운영용 계정 매핑, 인증값을 저장소나 검토용 파일에 넣지 않는다.

## 검토 기준

- 선생님앱 원본은 maple-student 235차수 07f4afd51bf3cffebf64b6f54e18d4fe39409168이다.
- 서버 원본은 171판 worker.js이며 prepare.mjs의 baseline이 일치해야 한다. 다른 판이면 중단하고 바뀐 부분을 먼저 검토한다. 이전 서버 원고를 덮어씌우지 않는다.
- 원본 JSON은 MYBOX 학원/커리큘럼/정규커리/정규커리-코워크/지각숙제 동사-1222/챗GPT 지시문-1222/단어 데이터 1222.json이다. SHA-256은 b3803a3b9bd9a2ae4089bc7a6579b39ed2809542a808491c94ee112314dbface이다.
- 준비된 통합 원고는 MYBOX 작업 폴더의 서버정본후보/worker.review.mjs다. 선별 경로와 처리기, 2,316개 원본, 인증 연동 코드가 함께 있다. 기존 비공개 값·주석 등은 171판에서만 복원할 수 있는 번호로 바꾸었다. 실제 교직원 ID는 비웠다. 이 파일은 직접 실행을 막았다. 검토 ZIP이나 학생앱 공개 폴더에 넣지 않는다.
- prepare.mjs의 readBooks는 원본 구조, 10개 이름, 개수, 고유 ID와 단계별 번호를 검사한다. candidate.mjs의 resolveCandidate에 검증된 171판 원문, 통합 원고, readBooks 결과, 교직원 계정 객체를 전달한다. jigak은 김은민, sukje는 추예은의 승인된 계정 ID를 문자열로 넣는다. admin, 중복, 빈 ID는 허용하지 않는다. u1과 u2는 가상 계정 전용이다.
- assemble.mjs는 메모리 검증만 하고 통합된 운영 코드를 출력하지 않는다. 표준 입력으로 171판 UTF-8 원문을 전달한다. 인수는 --check, 원본 단어 JSON 경로, 통합 원고 경로 순서다. --freeze는 처음 보관할 때만 쓰며 기존 파일은 덮어쓰지 않는다. 검증은 복원 결과와 직접 조합한 결과가 같아야 통과한다. 어느 명령에도 배포 기능은 없다.

## 다음 서버 판에서 선별을 보존하는 법

1. 지금은 통합 검토본이다. 기존 운영 171판과 다르면 다른 채팅의 변경분을 먼저 대조한다. 해시만 바꾸거나 옛 원문으로 되돌리지 않는다. 승인 후 서버를 먼저 반영해 확인하고, 그다음 앱을 반영한다.
2. 처음 운영 반영한 뒤에는 **선별 기능을 포함한 최신 활성 서버 판**에서 다음 작업을 시작한다. 이미 포함한 원고에 171판 조합을 다시 하지 않는다. 실제 반영한 판 번호와 지문은 그때 인계 기록에 추가한다.
3. 이후 변경할 때마다 로컬 검증 시 최종 서버 소스 전체를 표준 입력으로 node server/selection/verify.mjs에 전달한다. 기존 판, 복원하지 않은 검토용 원고, 연결·저장 처리·원본 누락이면 종료 코드 1로 중단한다. 실제 코드나 인증값을 화면에 출력하지 않는다. 검사는 @babel/parser를 사용한다. 구조를 리팩터링하면 해당 검사와 연동 시험을 함께 갱신한다.
4. 가상 원장과 두 담당자, 비담당 계정으로 조회 및 수정 검사를 함께 한다. 정상 응답의 feature 값은 staff-selection/v1이다. 403은 권한 없음, 404 또는 응답 형식 불일치는 서버 확인 안내다. 일반 교재는 계속 열려야 한다. 이 검사는 배포 시스템에 자동 설치되지 않았다.

## 검토할 동작

1. 기존 handleVoca의 첫머리에 정확히 /voca/staff-selection 한 경로만 연결한다. 기존 사용자 인증과 태블릿 인증을 그대로 쓴다. 원장과 해당 교직원 외에는 조회와 수정이 거절되어야 한다. 요청의 종류·편집자·수정 시각을 신뢰하지 않는다.
2. 원본은 서버 모듈에 포함하고 R2 PRINT_FILES 아래 staff-selection/v1/jigak.json과 sukje.json에는 편집한 단어만 둔다. 공용 voca/ 폴더, 일반 교재, 기존 선별 파일과 섞지 않는다. ID가 같으면 다시 조합해도 편집 내용이 우선이다.
3. 같은 단어는 수정 순번, 종류별 파일은 R2 조건부 쓰기로 충돌을 확인한다. 최초 생성과 기존 파일을 구분한다. 저장 실패 시 목록을 다시 읽는다. 이전 기록이 깨져 있거나 원본과 맞지 않으면 덮어쓰지 않는다.
4. 엑셀은 로그인을 다시 확인한 조회 결과만 쓴다. 단어 ID·원래 단계는 그대로 유지한다. 서버에 있는 계정 ID 또는 인증값은 엑셀에 넣지 않는다.
5. 클로드는 앱과 서버를 모두 검토한다. 이후 실제 적용 직전 두 앱의 최신 커밋, 차수, 서버 활성판, 계정 ID 두 개와 배포 연동 설정을 대조한다. 권한, 저장 충돌, 오류 복구, 기존 숙제, QR 및 타 채팅의 변경을 특히 확인한다.

## 로컬 재현

Node 24에서 의존성을 설치하고 SELECTION_SOURCE 환경 변수로 MYBOX 원본 JSON을 가리킨다. 가상 계정 검사는 운영과 연결하지 않는다.

- node --test tests/*.test.mjs — SELECTION_SOURCE가 비어 있으면 새 6건은 건너뛰므로 합계를 확인한다.
- npx vite build — 검사 빌드는 VITE_STUDENT_SYNC_API_URL을 https://sync.invalid/student-bundle 로, VITE_VIDEO_WATCH_API_URL을 https://sync.invalid/video-watch 로 설정한다.
- node tests/selection.browser.cjs — Playwright와 Edge가 필요하다. EDGE는 브라우저 실행 파일이며 TEST_ROOT는 앱 밖 임시 폴더다. BUILT=1로 두면 빌드 결과를 검사한다.
- python tests/selection-export.py — 위에서 받은 세 개의 XLSX를 openpyxl로 대조한다.
- node tests/selection-webkit.cjs — Windows WebKit에서 아이폰·아이패드의 화면 폭과 기기 식별 정보를 모사한다. 공유 기능은 모의 처리이며 실제 기기 확인과 구분한다.
- node tests/selection-integrate.cjs — SELECTION_CANDIDATE에 통합 검토 원고 경로를 지정하고 검증한 171판 UTF-8 원문을 표준 입력으로만 전달한다. 기존 tests/tablet/mock.cjs와 Miniflare 3 로컬 R2를 이용한다. SELECTION_LAB=1이면 QR 및 화면 연동 검사까지 진행한다. CHROME은 Edge 경로이며 playwright-core, jsqr, pngjs가 필요하다. 외부 통신은 가상 DB와 브라우저 경로 처리기로 막았다. 시험 의존성은 MYBOX 밖에만 설치한다.
