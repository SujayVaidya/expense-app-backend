import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { getAuthenticatedUserId, requireRouteParam } from '../../shared/utils/requestContext';
import { sendData } from '../../shared/utils/httpResponse';
import * as categoriesService from './categories.service';
import {
  createCategorySchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
} from './categories.schema';

export const categoriesRouter = Router();

categoriesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const query = listCategoriesQuerySchema.parse(req.query);
    const categories = await categoriesService.listCategories(userId, query);
    sendData(res, 200, categories);
  }),
);

categoriesRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const input = createCategorySchema.parse(req.body);
    const category = await categoriesService.createCategory(userId, input);
    sendData(res, 201, category);
  }),
);

categoriesRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const input = updateCategorySchema.parse(req.body);
    const category = await categoriesService.updateCategory(
      userId,
      requireRouteParam(req, 'id'),
      input,
    );
    sendData(res, 200, category);
  }),
);
