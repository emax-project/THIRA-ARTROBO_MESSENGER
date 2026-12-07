# THIRA PostgreSQL 그룹웨어 계정·조직 연동

메신저 PostgreSQL과 그룹웨어 PostgreSQL은 별도 연결이다. 그룹웨어에는 마이그레이션이나 쓰기를 하지 않으며 모든 조회를 READ ONLY 트랜잭션으로 실행한다.

메신저 서버 환경변수:

```dotenv
GROUPWARE_AUTH_ENABLED=true
GROUPWARE_ENV_FILE=E:/NEW_TARGW/backend/.env
GROUPWARE_PG_SCHEMA=emax
GROUPWARE_CORPORATION_CODE=T01
```

`GROUPWARE_ENV_FILE`은 서버의 기존 그룹웨어 DB 접속 설정을 읽는다. 비밀번호를 저장소나 별도 명령 인수로 복사하지 않는다. 이 파일을 읽을 수 있는 기존 서버 실행 계정으로 실행한다.

먼저 `node scripts/sync-groupware-postgres.js --dry-run`으로 법인·부서·계정 수를 확인한다. 백업 후 `node scripts/sync-groupware-postgres.js`를 실행하고 서비스를 재시작한다. 이후 서버 시작과 5분 간격으로 자동 동기화한다. 오류가 나면 기존 조직을 지우지 않는다.

로그인 ID 또는 그룹웨어 이메일을 입력할 수 있다. 계정은 `gw:<법인 ID>:<그룹웨어 사용자 ID>`로 매핑한다. 기존 로컬 계정을 이메일만으로 연결하거나 관리자·감사 권한을 가져오지 않는다. 이메일이 없거나 기존 계정/관리자 이메일과 충돌하면 결정적인 `@thira.invalid` 내부 식별자를 사용한다.

그룹웨어의 scrypt `s2$16384$8$1$...` 해시를 검증하며 사용 중지·잠금·인증 DB 장애 때 로컬 비밀번호로 폴백하지 않는다. 연동 계정의 메신저 내 비밀번호 변경·관리자 초기화는 막고 그룹웨어에서 변경하도록 안내한다. 기존 로컬 관리자 로그인은 유지한다. 실제 비밀번호 성공 검증은 사용자가 그룹웨어 계정으로 수행한다.

동기화에서 제외되거나 잠긴 직원의 메신저 계정은 비활성화하고 세션을 폐기한다. 재활성화는 그룹웨어 복구 후 메신저 관리자도 사용 재개를 해야 한다. 기존 관리자의 수동 사용 중지 상태를 자동으로 해제하지 않는다. 부서의 수동 정렬·숨김 설정은 유지한다.

기존 MSSQL/LDAP/티켓 SSO 설정과 별도 기능이다. PostgreSQL 연동의 이름공간 ID를 기존 MSSQL 티켓 SSO의 직원 ID로 사용하지 않는다. 티켓 SSO는 별도 호환 작업 없이 활성화하지 않는다.
