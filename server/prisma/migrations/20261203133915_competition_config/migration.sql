-- CreateTable
CREATE TABLE "CompetitionConfig" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "numLanes" INTEGER NOT NULL DEFAULT 6,
    "usableLanes" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5, 6]::INTEGER[],
    "semifinalMultiplier" INTEGER NOT NULL DEFAULT 2,
    "finalMultiplier" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompetitionConfig_pkey" PRIMARY KEY ("id")
);
