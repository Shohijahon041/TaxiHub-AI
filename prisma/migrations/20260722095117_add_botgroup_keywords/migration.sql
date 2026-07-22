-- AlterTable
ALTER TABLE "public"."TaxiPost" ADD COLUMN     "aiRawResponse" TEXT,
ADD COLUMN     "keywords" TEXT,
ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "public"."BotGroup" (
    "id" SERIAL NOT NULL,
    "telegramId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "messageCount" INTEGER NOT NULL DEFAULT 0,
    "taxiCount" INTEGER NOT NULL DEFAULT 0,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastMessageAt" TIMESTAMP(3),

    CONSTRAINT "BotGroup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BotGroup_telegramId_key" ON "public"."BotGroup"("telegramId");

-- CreateIndex
CREATE INDEX "BotGroup_telegramId_idx" ON "public"."BotGroup"("telegramId");

-- CreateIndex
CREATE INDEX "TaxiPost_chatId_idx" ON "public"."TaxiPost"("chatId");

-- CreateIndex
CREATE INDEX "TaxiPost_keywords_idx" ON "public"."TaxiPost"("keywords");
