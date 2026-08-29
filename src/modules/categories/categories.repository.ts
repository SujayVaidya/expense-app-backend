import type { Category, Prisma } from '@prisma/client';
import { prisma } from '../../shared/database/prisma';

/**
 * Categories are visible to a user if they are global (userId = null,
 * seeded system categories) or owned by that user (custom categories they
 * created). This filter must be applied everywhere categories are read.
 */
export function visibleToUser(userId: string): Prisma.CategoryWhereInput {
  return { OR: [{ userId: null }, { userId }] };
}

export function findMany(
  userId: string,
  filters: { type?: 'INCOME' | 'EXPENSE'; includeInactive: boolean },
): Promise<Category[]> {
  return prisma.category.findMany({
    where: {
      ...visibleToUser(userId),
      ...(filters.type ? { type: filters.type } : {}),
      ...(filters.includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ parentId: 'asc' }, { name: 'asc' }],
  });
}

export function findByIdVisibleToUser(id: string, userId: string): Promise<Category | null> {
  return prisma.category.findFirst({ where: { id, ...visibleToUser(userId) } });
}

export function findByIdOwnedByUser(id: string, userId: string): Promise<Category | null> {
  return prisma.category.findFirst({ where: { id, userId } });
}

export function create(
  userId: string,
  data: { name: string; type: 'INCOME' | 'EXPENSE'; parentId: string | null },
): Promise<Category> {
  return prisma.category.create({ data: { ...data, userId } });
}

export function update(id: string, data: Prisma.CategoryUpdateInput): Promise<Category> {
  return prisma.category.update({ where: { id }, data });
}

export function countChildren(parentId: string): Promise<number> {
  return prisma.category.count({ where: { parentId } });
}
