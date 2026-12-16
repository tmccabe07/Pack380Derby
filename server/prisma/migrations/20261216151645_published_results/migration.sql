-- AlterTable
ALTER TABLE "CompetitionConfig" ADD COLUMN     "publishedResults" TEXT[] DEFAULT ARRAY[]::TEXT[];
