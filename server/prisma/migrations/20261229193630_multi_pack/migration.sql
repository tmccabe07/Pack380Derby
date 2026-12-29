-- AlterTable
ALTER TABLE "CompetitionConfig" ADD COLUMN     "multiPack" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Racer" ADD COLUMN     "pack" VARCHAR(30);
