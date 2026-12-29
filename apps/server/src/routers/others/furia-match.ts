import {
  createFuriaSchedule,
  fetchFuriaMatch,
  scheduleError
} from '../../helpers/furia-match';
import { logger } from '../../logger';
import { protectedProcedure } from '../../utils/trpc';

const schedule = createFuriaSchedule(async () => {
  try {
    return await fetchFuriaMatch();
  } catch (error) {
    logger.warn('FURIA schedule unavailable (%s)', scheduleError(error));
    throw error;
  }
});
export const furiaMatchRoute = protectedProcedure.query(() => schedule());
