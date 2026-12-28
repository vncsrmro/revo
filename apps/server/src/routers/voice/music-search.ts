import { RateLimiter } from '@sharkord/shared';
import { z } from 'zod';
import { getCurrentVoiceRuntime } from '../../helpers/get-current-voice-runtime';
import { musicSearchEnabled, searchMusic } from '../../helpers/music-metadata';
import { invariant } from '../../utils/invariant';
import { protectedProcedure } from '../../utils/trpc';

export const musicSearchRoute = protectedProcedure
  .meta({ rateLimit: RateLimiter.SEARCH })
  .input(z.object({ q: z.string().trim().min(2).max(100) }))
  .query(async ({ ctx, input }) => {
    const { runtime } = await getCurrentVoiceRuntime(ctx);
    invariant(
      runtime.getUser(ctx.user.id) && musicSearchEnabled(),
      'Search unavailable'
    );
    const result = await searchMusic(input.q).catch(() => null);
    invariant(result, 'YouTube search unavailable');
    return result;
  });
