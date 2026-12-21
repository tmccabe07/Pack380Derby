-- A lane result of 0 used to mean "not run yet". 0 is never a valid place
-- (places start at 1), so treat it as missing: NULL now means "not scored".
-- The column is already nullable; this is a data-only migration. (#85)
UPDATE "HeatLane" SET "result" = NULL WHERE "result" = 0;
