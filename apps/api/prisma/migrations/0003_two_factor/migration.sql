-- Phase 2, slice 2: TOTP enrolment, login challenges and recovery codes.

CREATE TYPE "TwoFactorChallengePurpose" AS ENUM ('LOGIN', 'ENROLMENT');

ALTER TABLE "two_factor_methods" ADD COLUMN "last_used_step" INTEGER;

CREATE TABLE "two_factor_challenges" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "purpose" "TwoFactorChallengePurpose" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "ip_address" INET,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "two_factor_challenges_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "two_factor_challenges_attempts_check" CHECK ("attempts" >= 0)
);

CREATE UNIQUE INDEX "two_factor_challenges_token_hash_key" ON "two_factor_challenges"("token_hash");
CREATE INDEX "two_factor_challenges_employee_id_purpose_idx" ON "two_factor_challenges"("employee_id", "purpose");
CREATE INDEX "two_factor_challenges_expires_at_idx" ON "two_factor_challenges"("expires_at");

CREATE TABLE "two_factor_recovery_codes" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "code_hash" TEXT NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "two_factor_recovery_codes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "two_factor_recovery_codes_employee_id_code_hash_key" ON "two_factor_recovery_codes"("employee_id", "code_hash");
CREATE INDEX "two_factor_recovery_codes_employee_id_idx" ON "two_factor_recovery_codes"("employee_id");

ALTER TABLE "two_factor_challenges" ADD CONSTRAINT "two_factor_challenges_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "two_factor_recovery_codes" ADD CONSTRAINT "two_factor_recovery_codes_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
