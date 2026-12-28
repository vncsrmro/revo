import {
  ChannelPermission,
  Permission,
  RateLimiter,
  ServerEvents
} from '@sharkord/shared';
import { z } from 'zod';
import { assertChannelAccess } from '../../helpers/assert-channel-access';
import { getCurrentVoiceRuntime } from '../../helpers/get-current-voice-runtime';
import { musicId, musicMetadata } from '../../helpers/music-metadata';
import { MusicQueue } from '../../helpers/music-queue';
import { loadVoiceMoveDestination } from '../../helpers/voice-moderation';
import { VoiceRuntime } from '../../runtimes/voice';
import { invariant } from '../../utils/invariant';
import { protectedProcedure } from '../../utils/trpc';

const command = z.union([
  z.object({
    action: z.literal('move'),
    target: z.number().int(),
    session: z.string().uuid()
  }),
  z.object({ action: z.literal('disconnect'), session: z.string().uuid() }),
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
    const notify = (room = runtime, id = channelId) =>
      ctx.pubsub.publishFor(
        room.getState().users.map(({ userId }) => userId),
        ServerEvents.MUSIC_CHANGED,
        { channelId: id }
      );
    const queue = runtime.music;
    const cmd = input.command;
    if (cmd.action === 'move' || cmd.action === 'disconnect') {
      await ctx.needsPermission(
        cmd.action === 'move'
          ? Permission.MOVE_MEMBERS
          : Permission.MANAGE_USERS
      );
      if (cmd.action === 'move') {
        await loadVoiceMoveDestination(cmd.target);
        await assertChannelAccess(ctx, cmd.target);
        await ctx.needsChannelPermission(cmd.target, ChannelPermission.JOIN);
        await ctx.needsPermission(Permission.SHARE_SCREEN);
        await ctx.needsChannelPermission(
          cmd.target,
          ChannelPermission.SHARE_SCREEN
        );
      }
      invariant(
        runtime.music === queue &&
          runtime.getUser(user) &&
          ctx.currentVoiceChannelId === channelId,
        'Voice session changed'
      );
      if (cmd.action === 'disconnect') {
        invariant(
          queue.snapshot(user, 1, Date.now()).sessionId === cmd.session,
          'Session changed'
        );
        runtime.music = new MusicQueue();
      } else {
        const target = VoiceRuntime.findById(cmd.target);
        invariant(
          target && target !== runtime && target.getState().users.length > 0,
          'Choose an occupied room'
        );
        invariant(
          queue.moveTo(target.music, cmd.session, Date.now()),
          'Session changed or destination busy'
        );
        notify(target, cmd.target);
      }
      notify();
      return;
    }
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
      notify();
      const { sessionId, entries } = queue.snapshot(user, 1, Date.now());
      return entries[0]?.id === video.id ? sessionId : null;
    }
    const { users } = runtime.getState();
    invariant(
      queue.act(cmd.action, cmd.token, user, users.length, Date.now()),
      'Queue changed'
    );
    notify();
  });
