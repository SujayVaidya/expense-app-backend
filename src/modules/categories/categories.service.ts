import { DomainError, NotFoundError } from '../../shared/errors/AppError';
import * as categoriesRepository from './categories.repository';
import type {
  CreateCategoryInput,
  ListCategoriesQuery,
  UpdateCategoryInput,
} from './categories.schema';

export function listCategories(userId: string, query: ListCategoriesQuery) {
  return categoriesRepository.findMany(userId, {
    type: query.type,
    includeInactive: query.includeInactive,
  });
}

async function assertParentIsValid(
  userId: string,
  parentId: string,
  childType: 'INCOME' | 'EXPENSE',
) {
  const parent = await categoriesRepository.findByIdVisibleToUser(parentId, userId);
  if (!parent) {
    throw new NotFoundError('Parent category');
  }
  if (parent.parentId) {
    throw new DomainError('Categories only support one level of nesting');
  }
  if (parent.type !== childType) {
    throw new DomainError("A category must share its parent's type (INCOME/EXPENSE)");
  }
}

export async function createCategory(userId: string, input: CreateCategoryInput) {
  if (input.parentId) {
    await assertParentIsValid(userId, input.parentId, input.type);
  }
  return categoriesRepository.create(userId, {
    name: input.name,
    type: input.type,
    parentId: input.parentId ?? null,
  });
}

export async function updateCategory(userId: string, id: string, input: UpdateCategoryInput) {
  // Only the owner of a custom category may edit it — global/system categories are read-only.
  const existing = await categoriesRepository.findByIdOwnedByUser(id, userId);
  if (!existing) {
    throw new NotFoundError('Category');
  }
  return categoriesRepository.update(id, input);
}
