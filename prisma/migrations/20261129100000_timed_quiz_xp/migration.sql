-- CreateEnum
CREATE TYPE "AttemptFinish" AS ENUM ('SUBMITTED', 'TIMEOUT');

-- AlterTable
ALTER TABLE "Challenge" ADD COLUMN     "coverKey" TEXT,
ADD COLUMN     "isFree" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "level" "ExperienceLevel",
ADD COLUMN     "timeLimitMinutes" INTEGER,
ADD COLUMN     "xpPerCorrect" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "ChallengeQuestion" ADD COLUMN     "lessonId" TEXT;

-- CreateTable
CREATE TABLE "ChallengeAttempt" (
    "id" TEXT NOT NULL,
    "challengeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "layout" JSONB NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),
    "finishReason" "AttemptFinish",
    "correctCount" INTEGER,
    "totalCount" INTEGER,
    "score" INTEGER,
    "passed" BOOLEAN,
    "xpAwarded" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChallengeAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "XpAward" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "challengeId" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "XpAward_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChallengeAttempt_userId_startedAt_idx" ON "ChallengeAttempt"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "ChallengeAttempt_challengeId_finishedAt_idx" ON "ChallengeAttempt"("challengeId", "finishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ChallengeAttempt_challengeId_userId_number_key" ON "ChallengeAttempt"("challengeId", "userId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "XpAward_attemptId_key" ON "XpAward"("attemptId");

-- CreateIndex
CREATE INDEX "XpAward_userId_idx" ON "XpAward"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "XpAward_userId_challengeId_key" ON "XpAward"("userId", "challengeId");

-- CreateIndex
CREATE INDEX "ChallengeQuestion_lessonId_idx" ON "ChallengeQuestion"("lessonId");

-- AddForeignKey
ALTER TABLE "ChallengeQuestion" ADD CONSTRAINT "ChallengeQuestion_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChallengeAttempt" ADD CONSTRAINT "ChallengeAttempt_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "Challenge"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChallengeAttempt" ADD CONSTRAINT "ChallengeAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "XpAward" ADD CONSTRAINT "XpAward_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "XpAward" ADD CONSTRAINT "XpAward_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "Challenge"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "XpAward" ADD CONSTRAINT "XpAward_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ChallengeAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

