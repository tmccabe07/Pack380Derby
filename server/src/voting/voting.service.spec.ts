import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { VotingService } from './voting.service';
import { CarPhotoService } from '../car/car-photo.service';
import { PrismaService } from '../prisma/prisma.service';

// The category routes rely on the service to throw NotFoundException (the
// controller passes it straight through), so the 404 behavior is tested here.
describe('VotingService', () => {
  let service: VotingService;

  const category = { id: 1, name: 'Best Design', description: 'Coolest car' };

  const mockPrismaService = {
    voteCategory: {
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    vote: {
      deleteMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VotingService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: CarPhotoService, useValue: {} },
      ],
    }).compile();

    service = module.get<VotingService>(VotingService);
  });

  describe('updateCategory', () => {
    it('updates an existing category', async () => {
      const updated = { ...category, name: 'Best Paint' };
      mockPrismaService.voteCategory.findUnique.mockResolvedValue(category);
      mockPrismaService.voteCategory.update.mockResolvedValue(updated);

      await expect(
        service.updateCategory(1, { name: 'Best Paint' }),
      ).resolves.toEqual(updated);
      expect(mockPrismaService.voteCategory.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { name: 'Best Paint' },
      });
    });

    it('throws NotFoundException and does not update when the category does not exist', async () => {
      mockPrismaService.voteCategory.findUnique.mockResolvedValue(null);

      await expect(
        service.updateCategory(999, { name: 'Best Paint' }),
      ).rejects.toThrow(
        new NotFoundException('Vote category with ID 999 not found'),
      );
      expect(mockPrismaService.voteCategory.update).not.toHaveBeenCalled();
    });
  });

  describe('deleteCategory', () => {
    it('deletes the category and its votes', async () => {
      mockPrismaService.voteCategory.findUnique.mockResolvedValue({
        ...category,
        votes: [{ id: 10 }],
      });
      mockPrismaService.voteCategory.delete.mockResolvedValue(category);

      await expect(service.deleteCategory(1)).resolves.toEqual(category);
      expect(mockPrismaService.vote.deleteMany).toHaveBeenCalledWith({
        where: { categoryId: 1 },
      });
      expect(mockPrismaService.voteCategory.delete).toHaveBeenCalledWith({
        where: { id: 1 },
      });
    });

    it('throws NotFoundException and deletes nothing when the category does not exist', async () => {
      mockPrismaService.voteCategory.findUnique.mockResolvedValue(null);

      await expect(service.deleteCategory(999)).rejects.toThrow(
        new NotFoundException('Vote category with ID 999 not found'),
      );
      expect(mockPrismaService.vote.deleteMany).not.toHaveBeenCalled();
      expect(mockPrismaService.voteCategory.delete).not.toHaveBeenCalled();
    });
  });
});
