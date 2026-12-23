-- Stable number written on each car, separate from the database id (#93).
-- Existing cars keep the number they already carry: their id.
ALTER TABLE "Car" ADD COLUMN "carNumber" INTEGER;
UPDATE "Car" SET "carNumber" = "id";
ALTER TABLE "Car" ALTER COLUMN "carNumber" SET NOT NULL;
CREATE UNIQUE INDEX "Car_carNumber_key" ON "Car"("carNumber");
