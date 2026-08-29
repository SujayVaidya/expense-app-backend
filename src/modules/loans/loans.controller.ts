import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { getAuthenticatedUserId, requireRouteParam } from '../../shared/utils/requestContext';
import { sendData } from '../../shared/utils/httpResponse';
import * as loansService from './loans.service';
import { createLoanSchema, updateLoanSchema } from './loans.schema';

export const loansRouter = Router();

loansRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const loans = await loansService.listLoans(userId);
    sendData(res, 200, loans);
  }),
);

loansRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const input = createLoanSchema.parse(req.body);
    const loan = await loansService.createLoan(userId, input);
    sendData(res, 201, loan);
  }),
);

loansRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const loan = await loansService.getLoan(userId, requireRouteParam(req, 'id'));
    sendData(res, 200, loan);
  }),
);

loansRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const input = updateLoanSchema.parse(req.body);
    const loan = await loansService.updateLoan(userId, requireRouteParam(req, 'id'), input);
    sendData(res, 200, loan);
  }),
);

loansRouter.get(
  '/:id/amortization-schedule',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const schedule = await loansService.getAmortizationSchedule(
      userId,
      requireRouteParam(req, 'id'),
    );
    sendData(res, 200, schedule);
  }),
);
