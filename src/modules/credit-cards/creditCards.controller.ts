import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { getAuthenticatedUserId, requireRouteParam } from '../../shared/utils/requestContext';
import { sendData } from '../../shared/utils/httpResponse';
import * as creditCardsService from './creditCards.service';
import { createCreditCardSchema, updateCreditCardSchema } from './creditCards.schema';

export const creditCardsRouter = Router();

creditCardsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const cards = await creditCardsService.listCreditCards(userId);
    sendData(res, 200, cards);
  }),
);

creditCardsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const input = createCreditCardSchema.parse(req.body);
    const card = await creditCardsService.createCreditCard(userId, input);
    sendData(res, 201, card);
  }),
);

creditCardsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const card = await creditCardsService.getCreditCard(userId, requireRouteParam(req, 'id'));
    sendData(res, 200, card);
  }),
);

creditCardsRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthenticatedUserId(req);
    const input = updateCreditCardSchema.parse(req.body);
    const card = await creditCardsService.updateCreditCard(
      userId,
      requireRouteParam(req, 'id'),
      input,
    );
    sendData(res, 200, card);
  }),
);
