-- Remove the placeholder "blank" racers and cars that race generation used to
-- create for empty lanes (#86). An empty lane is now just a lane with no
-- HeatLane row. Only rows matching every placeholder field are removed, so a
-- real scout named "Blank" is kept. The same rules are in
-- src/data-export/placeholders.ts.

CREATE TEMP TABLE "_placeholder_car" AS
  SELECT "id" FROM "Car"
  WHERE "name" = 'blank' AND "weight" = '0' AND "year" = 9999 AND "image" = 'blank';

DELETE FROM "HeatLane" WHERE "carId" IN (SELECT "id" FROM "_placeholder_car");
DELETE FROM "Vote" WHERE "carId" IN (SELECT "id" FROM "_placeholder_car");
DELETE FROM "Car" WHERE "id" IN (SELECT "id" FROM "_placeholder_car");

-- Placeholder racers, including any left without a car. A racer that still
-- has a car (or cast a vote) isn't a placeholder, so it stays.
DELETE FROM "Racer" r
WHERE r."name" = 'blank' AND r."den" = 'N/A' AND r."rank" = 'N/A'
  AND NOT EXISTS (SELECT 1 FROM "Car" c WHERE c."racerId" = r."id")
  AND NOT EXISTS (SELECT 1 FROM "Vote" v WHERE v."voterId" = r."id");

DROP TABLE "_placeholder_car";
