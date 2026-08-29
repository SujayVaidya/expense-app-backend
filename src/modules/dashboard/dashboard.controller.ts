import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { getAuthenticatedUserId } from '../../shared/utils/requestContext';
import { sendData } from '../../shared/utils/httpResponse';
import * as dashboardService from './dashboard.service';
import { asOfQuerySchema, monthQuerySchema, trendQuerySchema } from './dashboard.schema';

export const dashboardRouter = Router();

dashboardRouter.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const summary = await dashboardService.getSummary(userId);
    sendData(res, 200, summary);
  }),
);

dashboardRouter.get(
  '/monthly',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { year, month } = monthQuerySchema.parse(req.query);
    const summary = await dashboardService.getMonthlySummary(userId, year, month);
    sendData(res, 200, summary);
  }),
);

dashboardRouter.get(
  '/category-spending',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { year, month } = monthQuerySchema.parse(req.query);
    const categorySpending = await dashboardService.getCategorySpending(userId, year, month);
    sendData(res, 200, categorySpending);
  }),
);

dashboardRouter.get(
  '/net-worth',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { date } = asOfQuerySchema.parse(req.query);
    const netWorth = await dashboardService.getNetWorth(userId, date);
    sendData(res, 200, netWorth);
  }),
);

dashboardRouter.get(
  '/net-worth/trend',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { months } = trendQuerySchema.parse(req.query);
    const trend = await dashboardService.getNetWorthTrend(userId, months);
    sendData(res, 200, trend);
  }),
);

dashboardRouter.get(
  '/income-expense-trend',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { months } = trendQuerySchema.parse(req.query);
    const trend = await dashboardService.getIncomeExpenseTrend(userId, months);
    sendData(res, 200, trend);
  }),
);

dashboardRouter.get(
  '/debt',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const { months } = trendQuerySchema.parse(req.query);
    const trend = await dashboardService.getDebtTrend(userId, months);
    sendData(res, 200, trend);
  }),
);

dashboardRouter.get(
  '/credit-utilization',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const utilization = await dashboardService.getCreditUtilization(userId);
    sendData(res, 200, utilization);
  }),
);
