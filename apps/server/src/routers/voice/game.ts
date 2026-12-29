import { gameCatalog, RateLimiter, ServerEvents } from '@sharkord/shared';
import { z } from 'zod';
import { publishVoicePresence } from '../../db/publishers';
import { getCurrentVoiceRuntime } from '../../helpers/get-current-voice-runtime';
import { invariant } from '../../utils/invariant';
import { protectedProcedure } from '../../utils/trpc';

export const gameRoute = protectedProcedure
  .meta({ rateLimit: RateLimiter.VOICE_STATE })
  .input(
    z.object({
      channelId: z.number().int(),
      name: z
        .string()
        .max(50)
        .refine((value) => gameCatalog.some((game) => game.name === value))
        .nullable()
    })
  )
  .mutation(async ({ ctx, input }) => {
    const { runtime, channelId } = await getCurrentVoiceRuntime(ctx);
    const userId = ctx.user.id;
    invariant(
      channelId === input.channelId && runtime.getUser(userId),
      'Join this channel first'
    );
    if ((runtime.getUserState(userId).game?.name ?? null) === input.name)
      return;
    runtime.updateUserState(userId, {
      game: input.name ? { name: input.name, since: Date.now() } : null
    });
    await publishVoicePresence(runtime, ServerEvents.USER_VOICE_STATE_UPDATE, {
      channelId,
      userId,
      state: runtime.getUserState(userId)
    });
  });
