import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { getAuthenticatedUserId, requireRouteParam } from '../../shared/utils/requestContext';
import { sendData, sendNoContent } from '../../shared/utils/httpResponse';
import * as transactionsService from './transactions.service';
import {
  createTransactionSchema,
  listTransactionsQuerySchema,
  updateTransactionSchema,
} from './transactions.schema';

export const transactionsRouter = Router();

transactionsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const query = listTransactionsQuerySchema.parse(req.query);
    const result = await transactionsService.listTransactions(userId, query, {
      page: query.page,
      pageSize: query.pageSize,
    });
    sendData(res, 200, result);
  }),
);

transactionsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const input = createTransactionSchema.parse(req.body);
    const transaction = await transactionsService.createTransaction(userId, input);
    sendData(res, 201, transaction);
  }),
);

transactionsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const transaction = await transactionsService.getTransaction(
      userId,
      requireRouteParam(req, 'id'),
    );
    sendData(res, 200, transaction);
  }),
);

transactionsRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const input = updateTransactionSchema.parse(req.body);
    const transaction = await transactionsService.updateTransaction(
      userId,
      requireRouteParam(req, 'id'),
      input,
    );
    sendData(res, 200, transaction);
  }),
);

transactionsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    await transactionsService.deleteTransaction(userId, requireRouteParam(req, 'id'));
    sendNoContent(res);
  }),
);
