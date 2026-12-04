-- 부서 숨기기: 삭제 대신 조직도·선택 화면에서만 가리고, 부서 관리 화면에서는 계속 보여
-- 나중에 다시 노출(복원)할 수 있게 한다.
ALTER TABLE "Department" ADD COLUMN IF NOT EXISTS "hidden" BOOLEAN NOT NULL DEFAULT false;
