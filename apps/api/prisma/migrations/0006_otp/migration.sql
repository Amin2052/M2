-- Phase 2: phone OTP challenges for lookup, wishlist, returns and COD.

CREATE TYPE "OtpPurpose" AS ENUM ('ORDER_LOOKUP', 'WISHLIST', 'RETURN_REQUEST', 'COD_VERIFICATION', 'STAFF_LOGIN');

CREATE TABLE "otp_challenges" (
    "id" UUID NOT NULL,
    "phone" CITEXT NOT NULL,
    "purpose" "OtpPurpose" NOT NULL,
    "code_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "ip_address" INET,
    "device_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_challenges_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "otp_challenges_attempts_check" CHECK ("attempts" >= 0),
    CONSTRAINT "otp_challenges_max_attempts_check" CHECK ("max_attempts" > 0),
    CONSTRAINT "otp_challenges_expiry_check" CHECK ("expires_at" > "created_at")
);

CREATE INDEX "otp_challenges_phone_purpose_created_at_idx" ON "otp_challenges"("phone", "purpose", "created_at");
CREATE INDEX "otp_challenges_expires_at_idx" ON "otp_challenges"("expires_at");
