(() => {
  if (window.top !== window || location.origin !== 'https://revo.romei.ro' || !window.__revoDesktop) return;
  async function captureAudio(pid, video) {
    const core = window.__TAURI__.core;
    const id = crypto.randomUUID();
    const channel = new core.Channel();
    const context = new AudioContext({ sampleRate: 48000 });
    const destination = context.createMediaStreamDestination();
    const track = destination.stream.getAudioTracks()[0];
    let next = 0;
    let closed = false;
    let timer;
    function stop() {
      if (closed) return;
      closed = true;
      clearInterval(timer);
      window.removeEventListener('pagehide', stop);
      video.removeEventListener('ended', stop);
      track.stop();
      void context.close().catch(() => {});
      void core.invoke('stop_app_audio', { id }).catch(() => {});
    }
    channel.onmessage = bytes => {
      if (closed || context.state !== 'running') return;
      const pcm = new Int16Array(bytes);
      const frames = pcm.length / 2;
      if (!frames || next > context.currentTime + 0.18) return;
      const buffer = context.createBuffer(2, frames, 48000);
      for (let ch = 0; ch < 2; ch++) {
        const out = buffer.getChannelData(ch);
        for (let i = 0; i < frames; i++) out[i] = pcm[2 * i + ch] / 32768;
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(destination);
      if (next < context.currentTime + 0.005) next = context.currentTime + 0.045;
      source.start(next);
      next += buffer.duration;
    };
    try {
      window.addEventListener('pagehide', stop, { once: true });
      video.addEventListener('ended', stop, { once: true });
      await context.resume();
      await core.invoke('start_app_audio', { pid, id, samples: channel });
      if (closed || video.readyState !== 'live') throw Error('Transmissão encerrada');
      timer = setInterval(() => {
        if (track.readyState === 'ended' || video.readyState === 'ended') stop();
        else void core.invoke('keep_app_audio', { id }).catch(stop);
      }, 1000);
      return track;
    } catch (error) {
      stop();
      throw error;
    }
  }
  window.__revoDesktop.captureAppAudio = captureAudio;
  window.__revoDesktop.captureSystemAudio = video => captureAudio(0, video);
})();
