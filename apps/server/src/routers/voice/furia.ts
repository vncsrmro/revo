import { ChannelPermission, Permission, RateLimiter } from '@sharkord/shared';
import { z } from 'zod';
import { furiaCenter } from '../../helpers/furia-center';
import { getCurrentVoiceRuntime } from '../../helpers/get-current-voice-runtime';
import { invariant } from '../../utils/invariant';
import { protectedProcedure } from '../../utils/trpc';

export const centerRoute = protectedProcedure.query(async ({ ctx }) => {
  const data = await furiaCenter();
  if (!ctx.currentVoiceChannelId || !data.feed?.live)
    return { ...data, watching: null };
  const { runtime, channelId } = await getCurrentVoiceRuntime(ctx);
  return {
    ...data,
    watching:
      runtime.getUser(ctx.user.id) && runtime.furiaWatch === data.feed.live.id
        ? channelId
        : null
  };
});
export const watchRoute = protectedProcedure
  .meta({ rateLimit: RateLimiter.VOICE_REACTION })
  .input(z.object({ channelId: z.number().int(), match: z.number().int() }))
  .mutation(async ({ ctx, input }) => {
    await ctx.needsPermission(Permission.SHARE_SCREEN);
    await ctx.needsChannelPermission(
      input.channelId,
      ChannelPermission.SHARE_SCREEN
    );
    const { feed } = await furiaCenter();
    const { runtime, channelId } = await getCurrentVoiceRuntime(ctx);
    invariant(
      channelId === input.channelId &&
        runtime.getUser(ctx.user.id) &&
        feed?.live?.id === input.match &&
        feed.live.url,
      'Unavailable'
    );
    runtime.furiaWatch = input.match;
  });
