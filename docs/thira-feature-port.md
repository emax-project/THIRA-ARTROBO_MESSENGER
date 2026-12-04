# THIRA-ARTROBO 1.3.0 공통 기능 이식

기준: THIRA `df3cf92`, CSINTech `e7ea9b0`.

## 적용 내용

- 쪽지 내게 쓰기 및 받은 쪽지함 읽음 판정 수정
- 부서 숨김·복원, 하위 부서 제외, 관리자 사용자 관리에서 숨긴 부서 포함
- Windows 닫기(X) 시 최소화·작업표시줄 유지, 트레이·알림에서 창 복원
- 조직도 상태 변경 부분 갱신, 접속 상태 묶음 전송, 순간 끊김 유예, 재접속 분산
- 부서명 검색 시 하위 조직 포함, 빈 부서 제외, 겸직 인원수 중복 제거
- 관리자 권한 부여·회수, 계정 사용 중지·재개, 로그인 잠금 해제와 세션 무효화
- 감사 권한·대화 조회·내보내기·조회 이력, 삭제·만료 원본 보관과 보관 기간 설정
- 선택적 대화·첨부 저장 암호화와 기존 데이터 변환 도구
- 선택적 티켓 SSO, 내부 겸직 동기화 API, 한국 시간 자정 세션 만료
- 설정을 열 때 권한 새로 조회, 파일 다운로드·이미지 보기 개선, Node 22 빌드 설정

## THIRA 설정 유지

앱 ID·브랜드·서버 주소·업데이트 저장소는 THIRA 설정을 유지한다.
기존 메일 알림은 THIRA의 `WpuMailNotifyList` 조회를 그대로 유지한다.
CSINTech의 `McMailboxMsg` 조회로 교체하지 않는다.

CSINTech ERP의 HRA600 겸직 조회는 회사별 스키마이므로 가져오지 않았다.
THIRA의 기존 ERP 조회·동기화는 그대로이며, 겸직 연동은 THIRA 스키마를 확인해 별도로 연결하거나
`docs/groupware-affiliations.md`의 내부 API로 제공할 수 있다.

티켓 SSO는 THIRA 그룹웨어가 해당 API·계정 구조를 지원하는지 확인한 뒤 설정한다.
기존 일회용 토큰 SSO를 유지하며 `INTEGRATION_SHARED_SECRET`과 `GROUPWARE_API_URL`을 임의로 설정하지 않는다.
저장 암호화는 `DATA_ENCRYPTION_KEY`를 설정하기 전까지 비활성이다. 키 보관·변환 절차는
`docs/data-encryption.md`를 따른다. 기존 데이터를 자동으로 일괄 변환하지 않는다.

## 배포 순서

1. 운영 PostgreSQL 및 첨부 파일을 백업한다.
2. 서버를 중지하고 의존성을 설치한 뒤 Prisma Client를 생성한다.
3. 기존 배포 방식에 맞춰 스키마를 반영한다. Windows 자동 배포는 `pre-push.sql` 후 `prisma db push`를 사용한다.
   기존 운영 DB에 migration 이력이 없으면 임의로 `migrate deploy`로 전환하지 않는다.
4. 서버를 시작하고 `/health`, 로그인·조직도·쪽지 API를 확인한다.
5. 서버 확인 후 PC 앱 1.3.0을 릴리즈한다. 다른 회사의 같은 이름 태그를 사용하지 않도록 검증한 커밋을 직접 지정한다.

추가 스키마: `Department.hidden`, `User.adminGranted/auditGranted/disabled`,
`MessageArchive`, `AuditAccessLog`. 기존 사용자 플래그 기본값은 false이다.

## 검증 및 남은 확인

클라이언트 114개·서버 121개 단위 테스트, 클라이언트 타입 검사·빌드,
Prisma 스키마 검증과 변경 서버 파일 구문 검사를 통과했다.
전체 린트와 서버 타입 검사에는 기존 설정·코드 오류가 남아 있다.

운영 DB 반영 및 새 API 통합 테스트, Windows 작업표시줄 실제 조작은 배포 환경에서 확인해야 한다.
특히 숨긴 부서의 사용자 관리, 내게 쓴 쪽지의 읽음 상태, 권한 회수 후 세션 차단을 확인한다.
