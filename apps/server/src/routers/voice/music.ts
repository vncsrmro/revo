import { ServerEvents } from '@sharkord/shared';
import { z } from 'zod';
import { getCurrentVoiceRuntime } from '../../helpers/get-current-voice-runtime';
import { musicSearchEnabled } from '../../helpers/music-metadata';
import { invariant } from '../../utils/invariant';
import { protectedProcedure } from '../../utils/trpc';

export const musicRoute = protectedProcedure
  .input(z.object({ channelId: z.number().int() }))
  .query(async ({ ctx, input }) => {
    const { runtime, channelId } = await getCurrentVoiceRuntime(ctx);
    invariant(
      channelId === input.channelId && runtime.getUser(ctx.user.id),
      'Join this voice channel first'
    );
    const { users } = runtime.getState();
    return {
      ...runtime.music.snapshot(ctx.user.id, users.length, Date.now()),
      searchEnabled: musicSearchEnabled()
    };
  });

export const onMusicChangedRoute = protectedProcedure.subscription(
  async ({ ctx }) =>
    ctx.pubsub.subscribeFor(ctx.user.id, ServerEvents.MUSIC_CHANGED)
);
