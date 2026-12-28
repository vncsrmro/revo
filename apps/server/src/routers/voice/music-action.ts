import { ChannelPermission, Permission, RateLimiter } from '@sharkord/shared';
import { z } from 'zod';
import { getCurrentVoiceRuntime } from '../../helpers/get-current-voice-runtime';
import { musicId, musicMetadata } from '../../helpers/music-metadata';
import { invariant } from '../../utils/invariant';
import { protectedProcedure } from '../../utils/trpc';

const command = z.union([
  z.object({ action: z.literal('add'), id: musicId }),
  z.object({
    action: z.enum(['up', 'remove', 'vote']),
    token: z.string().uuid()
  })
]);
export const musicActionRoute = protectedProcedure
  .meta({ rateLimit: RateLimiter.VOICE_REACTION })
  .input(z.object({ channelId: z.number().int(), command }))
  .mutation(async ({ ctx, input }) => {
    const { runtime, channelId } = await getCurrentVoiceRuntime(ctx);
    const user = ctx.user.id;
    invariant(
      channelId === input.channelId && runtime.getUser(user),
      'Join this channel first'
    );
    const queue = runtime.music;
    const cmd = input.command;
    if (cmd.action === 'add') {
      await ctx.needsPermission(Permission.SHARE_SCREEN);
      await ctx.needsChannelPermission(
        channelId,
        ChannelPermission.SHARE_SCREEN
      );
      const video = await musicMetadata(cmd.id).catch(() => null);
      invariant(video, 'Video unavailable');
      invariant(
        runtime.music === queue &&
          runtime.getUser(user) &&
          ctx.currentVoiceChannelId === channelId,
        'Voice session changed'
      );
      invariant(queue.add(video, user, Date.now()), 'Duplicate or full queue');
      const { sessionId, entries } = queue.snapshot(user, 1, Date.now());
      return entries[0]?.id === video.id ? sessionId : null;
    }
    const { users } = runtime.getState();
    invariant(
      queue.act(cmd.action, cmd.token, user, users.length, Date.now()),
      'Queue changed'
    );
  });
