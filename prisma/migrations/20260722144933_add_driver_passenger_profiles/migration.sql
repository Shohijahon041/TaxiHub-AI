-- CreateTable
CREATE TABLE "public"."DriverProfile" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "carModel" TEXT,
    "carColor" TEXT,
    "carYear" INTEGER,
    "carPlate" TEXT,
    "carPhoto" TEXT,
    "hasAc" BOOLEAN NOT NULL DEFAULT false,
    "hasComfort" BOOLEAN NOT NULL DEFAULT false,
    "hasBagaj" BOOLEAN NOT NULL DEFAULT false,
    "hasTomBagaj" BOOLEAN NOT NULL DEFAULT false,
    "hasTinting" BOOLEAN NOT NULL DEFAULT false,
    "mainRoutes" TEXT,
    "workingHours" TEXT,
    "isUrgentNow" BOOLEAN NOT NULL DEFAULT false,
    "experience" INTEGER NOT NULL DEFAULT 0,
    "totalTrips" INTEGER NOT NULL DEFAULT 0,
    "maxPassengers" INTEGER NOT NULL DEFAULT 4,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DriverProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PassengerProfile" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "preferredCar" TEXT,
    "comfortLevel" TEXT,
    "mainRoutes" TEXT,
    "regularTimes" TEXT,
    "isUrgentNow" BOOLEAN NOT NULL DEFAULT false,
    "totalTrips" INTEGER NOT NULL DEFAULT 0,
    "needsLuggage" BOOLEAN NOT NULL DEFAULT false,
    "needsTomBagaj" BOOLEAN NOT NULL DEFAULT false,
    "needsAc" BOOLEAN NOT NULL DEFAULT false,
    "isSmokingOk" BOOLEAN NOT NULL DEFAULT false,
    "isPetsOk" BOOLEAN NOT NULL DEFAULT false,
    "isMusicOk" BOOLEAN NOT NULL DEFAULT true,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PassengerProfile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DriverProfile_userId_key" ON "public"."DriverProfile"("userId");

-- CreateIndex
CREATE INDEX "DriverProfile_userId_idx" ON "public"."DriverProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PassengerProfile_userId_key" ON "public"."PassengerProfile"("userId");

-- CreateIndex
CREATE INDEX "PassengerProfile_userId_idx" ON "public"."PassengerProfile"("userId");

-- AddForeignKey
ALTER TABLE "public"."DriverProfile" ADD CONSTRAINT "DriverProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PassengerProfile" ADD CONSTRAINT "PassengerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
