-- Car weight was free text (#221). Convert it to a number of ounces, keeping
-- the values: surrounding spaces and a trailing "oz" are dropped. Any other
-- text makes the migration fail, changing nothing, rather than guessing.
ALTER TABLE "Car"
  ALTER COLUMN "weight" TYPE DOUBLE PRECISION
  USING regexp_replace("weight", '\s*oz\s*$', '', 'i')::DOUBLE PRECISION;
