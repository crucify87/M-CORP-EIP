# M CORP EIP

사내 업무 포털입니다. Firebase Authentication의 이메일/비밀번호 계정으로 로그인하고 Cloud Firestore에 업무 기록을 저장합니다. 출퇴근 시각은 Firestore 서버 기준이며 업무 날짜는 한국 시간 기준입니다.

## 실행과 배포

1. Firebase 웹 앱 설정을 `.env.example`에 맞춰 `.env.local`에 저장합니다.
2. `pnpm install --frozen-lockfile`, `pnpm run lint`, `pnpm run build`를 실행합니다.
3. `firebase deploy --only firestore:rules --project <project-id>`로 규칙을 배포합니다.
4. `wrangler deploy`로 `dist/`를 Cloudflare Workers에 직접 배포합니다.

## 직원 등록

Firebase 콘솔의 Authentication에서 이메일/비밀번호로 직원을 추가합니다. Firestore에 `employees/{Authentication UID}` 문서를 만들고 `name`(문자열), `role`(문자열), `active`(불리언)를 설정합니다. 직원은 로그인 화면에서 자신의 비밀번호를 재설정할 수 있습니다. 접근을 중단하려면 해당 프로필의 `active`를 `false`로 변경합니다.

| 역할 | 권한 |
| --- | --- |
| `employee` | 자신의 결재 요청, 휴가, 경비, 출퇴근 기록 |
| `manager` (팀장) | 결재·휴가·경비 승인 및 반려, 전체 근태 조회 |
| `finance` | 전체 경비 조회 |
| `sales` | 영업 기록 등록 및 수주 단계 관리 |
| `warehouse` | 품목 등록 및 재고 수량 관리 |
| `admin` (최종관리자) | 결재·휴가·경비 승인 및 반려, 모든 업무 모듈의 관리 권한 |

관리 역할에는 직원 기본 권한도 포함됩니다. 팀장은 다른 직원의 신청에 1차 승인·반려 의견을 남길 수 있습니다. 최종관리자는 승인 대기 목록에서 확인 팝업을 거쳐 최종 승인·반려할 수 있습니다. 직원 및 역할 관리는 Firebase 콘솔에서 수행합니다.

## 임시 둘러보기 모드

`.env.production`의 `VITE_DEMO_MODE=true` 설정으로 운영 첫 화면에 예시 데이터 기반 둘러보기를 제공합니다. 실제 Firestore 데이터는 조회하거나 수정하지 않습니다. `?login`으로 직원 로그인 화면을 열 수 있습니다.

원래 로그인 필수 방식으로 복원하려면 `.env.production`을 `VITE_DEMO_MODE=false`로 변경한 뒤 `pnpm run build`, `pnpm dlx wrangler deploy`를 실행합니다.

## 로그인 없는 공개 조회

현재 `.env.production`의 `VITE_PUBLIC_MODE=true`로 실제 업무 기록을 읽기 전용 공개합니다. 공개 화면에는 등록·수정·삭제·승인 기능이 없습니다. Firestore 규칙의 `publicRead()`가 지정된 업무 컬렉션에 공개 읽기를 허용하며 쓰기 권한은 기존 로그인 규칙을 유지합니다.

로그인 필수로 복원할 때는 `VITE_PUBLIC_MODE=false`와 `VITE_DEMO_MODE=false`를 설정하고, `firestore.rules`의 `publicRead()`를 `false`로 바꿔 Firestore 규칙과 앱을 모두 재배포해야 합니다.

공개 모드의 업무 등록·수정·삭제·승인 기능이 활성화되어 있습니다. 누구나 실제 기록을 변경할 수 있으며 `firestore.rules`의 `publicWrite()`가 이 접근을 제어합니다. 로그인 방식 복원 시 `publicRead()`와 `publicWrite()`를 모두 false로 변경하고 규칙과 앱을 재배포합니다.


## 홈 회사 정보 편집

홈의 관리자 로그인에서 활성 관리자 계정(`employees/{uid}`의 `role: admin`)으로 접속하면 회사 소개·회사 연혁·조직도·재무 현황의 `내용 편집`을 사용할 수 있습니다. 직접 입력한 내용과 원본 첨부를 저장하며, 이미지는 본문에 표시하고 엑셀(XLSX/XLS/CSV)은 원본 다운로드로 제공합니다. 엑셀의 내용을 입력칸으로 자동 변환하지 않습니다.

첨부 제한은 항목당 5개, 개별 5MB, 합계 10MB입니다. 별도 파일 버킷 없이 기존 Firestore의 `companyFiles/{id}/chunks`에 원본을 256KB 단위로 저장합니다. `companyContent/{section}`이 참조하는 게시된 파일만 기존 홈 읽기 범위에 공개됩니다. 저장 전 업로드는 관리자만 읽을 수 있고, 저장 실패 시 임시 업로드를 정리합니다. 첨부 제외는 본문 연결을 제거하며 원본을 영구 삭제하지 않습니다.
