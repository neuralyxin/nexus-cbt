-- CreateTable
CREATE TABLE "Evaluation" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "transcript" TEXT NOT NULL,
    "transcriptSource" TEXT NOT NULL,
    "observations" JSONB,
    "marks" DOUBLE PRECISION,
    "maxMarks" DOUBLE PRECISION NOT NULL,
    "steps" JSONB,
    "missing" JSONB,
    "presentation" JSONB,
    "feedback" JSONB,
    "confidence" TEXT,
    "model" TEXT,
    "recheck" TEXT NOT NULL DEFAULT 'none',
    "recheckNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Evaluation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GlossaryTerm" (
    "id" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "en" TEXT NOT NULL,
    "hi" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GlossaryTerm_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Evaluation_recheck_idx" ON "Evaluation"("recheck");

-- CreateIndex
CREATE UNIQUE INDEX "Evaluation_attemptId_questionId_key" ON "Evaluation"("attemptId", "questionId");

-- CreateIndex
CREATE UNIQUE INDEX "GlossaryTerm_subject_en_key" ON "GlossaryTerm"("subject", "en");

-- AddForeignKey
ALTER TABLE "Evaluation" ADD CONSTRAINT "Evaluation_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "Attempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
