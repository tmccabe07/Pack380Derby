import { ArgumentMetadata, ValidationPipe } from '@nestjs/common';
import { isValidCarWeight, parseWeightText } from './car-weight';
import { CreateCarDto } from './dto/create-car.dto';
import { UpdateCarDto } from './dto/update-car.dto';

describe('isValidCarWeight', () => {
  it.each([0.001, 4.89, 4.999, 5])('allows %s', (weight) => {
    expect(isValidCarWeight(weight)).toBe(true);
  });

  it.each([0, -1, 5.001, 6, 4.9999, 1e-7, NaN, Infinity])(
    'rejects %s',
    (weight) => {
      expect(isValidCarWeight(weight)).toBe(false);
    },
  );
});

describe('parseWeightText', () => {
  it.each([
    ['5', 5],
    ['5.00', 5],
    [' 4.89 ', 4.89],
    ['.5', 0.5],
    ['5oz', 5],
    ['4.9 OZ', 4.9],
  ])('reads %j', (text, weight) => {
    expect(parseWeightText(text)).toBe(weight);
  });

  it.each(['', 'heavy', '4,9', '5 lbs', '-1', '0x5', '1e1'])(
    'does not read %j',
    (text) => {
      expect(parseWeightText(text)).toBeUndefined();
    },
  );
});

describe('weight in car requests', () => {
  // The same options as main.ts, which converts strings to the declared type.
  const pipe = new ValidationPipe({
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  });
  const check = (
    weight: unknown,
    metatype: ArgumentMetadata['metatype'] = CreateCarDto,
  ) =>
    pipe.transform(
      { name: 'Car', racerId: 1, weight },
      { type: 'body', metatype },
    ) as Promise<CreateCarDto>;

  it.each([4.89, 5, '5.00', '4.999'])('accepts %j as a number', async (w) => {
    await expect(check(w)).resolves.toMatchObject({ weight: Number(w) });
  });

  // An empty string converts to 0, so it must not slip through.
  it.each([0, 5.001, 4.8999, 1e-7, '', '5oz', 'heavy', null, undefined])(
    'rejects %j',
    async (w) => {
      await expect(check(w)).rejects.toMatchObject({ status: 400 });
    },
  );

  it('applies the limit to updates, and lets an update leave weight out', async () => {
    await expect(check(5.1, UpdateCarDto)).rejects.toMatchObject({
      status: 400,
    });
    await expect(check(undefined, UpdateCarDto)).resolves.toBeDefined();
  });
});
