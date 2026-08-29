import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { getAuthenticatedUserId, requireRouteParam } from '../../shared/utils/requestContext';
import { sendData, sendNoContent } from '../../shared/utils/httpResponse';
import * as accountsService from './accounts.service';
import {
  createAccountSchema,
  listAccountsQuerySchema,
  updateAccountSchema,
} from './accounts.schema';

export const accountsRouter = Router();

accountsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const query = listAccountsQuerySchema.parse(req.query);
    const accounts = await accountsService.listAccounts(userId, query);
    sendData(res, 200, accounts);
  }),
);

accountsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const input = createAccountSchema.parse(req.body);
    const account = await accountsService.createAccount(userId, input);
    sendData(res, 201, account);
  }),
);

accountsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const account = await accountsService.getAccount(userId, requireRouteParam(req, 'id'));
    sendData(res, 200, account);
  }),
);

accountsRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const input = updateAccountSchema.parse(req.body);
    const account = await accountsService.updateAccount(
      userId,
      requireRouteParam(req, 'id'),
      input,
    );
    sendData(res, 200, account);
  }),
);

accountsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    await accountsService.deactivateAccount(userId, requireRouteParam(req, 'id'));
    sendNoContent(res);
  }),
);
