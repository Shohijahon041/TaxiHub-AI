-- CreateTable
CREATE TABLE "public"."TaxiPost" (
    "id" SERIAL NOT NULL,
    "chatId" TEXT NOT NULL,
    "groupName" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "username" TEXT,
    "type" TEXT NOT NULL,
    "phone" TEXT,
    "fromCity" TEXT,
    "toCity" TEXT,
    "seats" INTEGER,
    "car" TEXT,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaxiPost_pkey" PRIMARY KEY ("id")
);
