import { useEffect, useRef } from 'react';

// Keep provider code in its iframe. Only accept events from this exact player.
export const useMusicClock = (soundCloud: boolean, startedAt: number) => {
  const frame = useRef<HTMLIFrameElement>(null);
  const start = useRef(startedAt);
  useEffect(() => {
    start.current = startedAt;
  }, [startedAt]);
  useEffect(() => {
    const player = frame.current;
    if (!player) return;
    const origin = soundCloud
      ? 'https://w.soundcloud.com'
      : 'https://www.youtube.com';
    const post = (message: object) =>
      player.contentWindow?.postMessage(JSON.stringify(message), origin);
    let lastSeek = -Infinity;
    let playing = false;
    let connected = false;
    const align = (position: unknown) => {
      if (typeof position !== 'number' || !Number.isFinite(position)) return;
      const now = performance.now();
      const target = Math.max(0, now - start.current);
      if (Math.abs(position - target) < 750 || now - lastSeek < 3000) return;
      lastSeek = now;
      post(
        soundCloud
          ? { method: 'seekTo', value: Math.round(target) }
          : { event: 'command', func: 'seekTo', args: [target / 1000, true] }
      );
    };
    const receive = (event: MessageEvent) => {
      if (
        event.origin !== origin ||
        event.source !== player.contentWindow ||
        typeof event.data !== 'string'
      )
        return;
      try {
        const msg = JSON.parse(event.data);
        if (soundCloud) {
          if (msg?.method === 'ready')
            post({ method: 'addEventListener', value: 'playProgress' });
          if (msg?.method === 'playProgress') align(msg.value?.currentPosition);
        } else if (
          msg?.event === 'infoDelivery' ||
          msg?.event === 'initialDelivery'
        ) {
          connected = true;
          const info = msg.info;
          if (typeof info?.playerState === 'number')
            playing = info.playerState === 1;
          if (playing && typeof info?.currentTime === 'number')
            align(info.currentTime * 1000);
        }
      } catch {
        return;
      }
    };
    window.addEventListener('message', receive);
    const listen = () => {
      if (!soundCloud && !connected)
        post({ event: 'listening', id: 1, channel: 'widget' });
    };
    player.addEventListener('load', listen);
    const timer = setInterval(() => {
      if (soundCloud || connected) clearInterval(timer);
      else listen();
    }, 500);
    return () => {
      clearInterval(timer);
      player.removeEventListener('load', listen);
      window.removeEventListener('message', receive);
    };
  }, [soundCloud]);
  return frame;
};
