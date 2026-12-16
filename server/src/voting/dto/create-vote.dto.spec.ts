import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateVoteDto } from './create-vote.dto';

// A vote without a voterId would replace the first vote found in the category
// (someone else's), so the DTO must reject it.
describe('CreateVoteDto', () => {
  const valid = { carId: 1, voterId: 2, score: 1, categoryId: 3 };

  it('accepts a vote with a voterId', async () => {
    const errors = await validate(plainToInstance(CreateVoteDto, valid));
    expect(errors).toHaveLength(0);
  });

  it('rejects a vote without a voterId', async () => {
    const { voterId: _omit, ...rest } = valid;
    void _omit;
    const errors = await validate(plainToInstance(CreateVoteDto, rest));
    expect(errors.map((e) => e.property)).toContain('voterId');
  });
});
