const {
  AudioPlayerStatus,
  NoSubscriberBehavior,
  StreamType,
  createAudioPlayer,
  createAudioResource
} = require('@discordjs/voice');

const guildQueues = new Map();
const MAX_QUEUE_SIZE = 50;
const youtubeApi = import('@distube/ytdl-core');
let youtubeClient;

async function getYoutubeClient() {
  const { Ytdl, SearchType } = await youtubeApi;
  if (!youtubeClient) {
    youtubeClient = new Ytdl({ timeoutMs: 20_000 });
  }
  return { client: youtubeClient, SearchType };
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return 'Tidak diketahui';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`
    : `${minutes}:${String(remainingSeconds).padStart(2, '0')}`;
}

async function resolveTrack(query) {
  const { client, SearchType } = await getYoutubeClient();
  let video;
  if (/^https?:\/\//i.test(query)) {
    const { parseVideoId } = await youtubeApi;
    const videoId = parseVideoId(query);
    if (!videoId) {
      throw new Error('Tautan tidak didukung. Gunakan tautan video YouTube atau cari berdasarkan judul.');
    }

    const info = await client.getInfo(videoId);
    video = info.videoDetails;
  } else {
    const results = await client.search(query, { type: SearchType.Video, limit: 10 });
    video = results.find(result => !result.isLive && !result.isUpcoming && result.lengthSeconds);
  }

  if (!video?.id || !video.title) {
    throw new Error('Lagu tidak ditemukan. Periksa judul atau tautan YouTube-nya.');
  }

  if (video.isLive || video.isUpcoming) {
    throw new Error('Live stream atau video yang belum dimulai belum didukung. Gunakan video biasa.');
  }

  return {
    title: video.title,
    url: `https://www.youtube.com/watch?v=${video.id}`,
    duration: formatDuration(video.lengthSeconds)
  };
}

function reportPlaybackError(state, guildId, track, error) {
  console.error(`[MUSIC ERROR] Playback gagal di guild ${guildId} untuk "${track.title}":`, error);

  if (state.textChannel?.send) {
    const reason = /abort|timeout/i.test(error?.message || '')
      ? 'Koneksi ke YouTube terputus atau timeout. Coba lagu ini lagi.'
      : 'Video tidak dapat diputar. Coba video YouTube lain yang tidak live, private, atau dibatasi.';
    state.textChannel.send({
      content: `❌ Gagal memutar **${track.title.slice(0, 100)}**. ${reason} Lagu dilewati dan antrean dilanjutkan.`,
      allowedMentions: { parse: [] }
    }).catch(sendError => {
      console.error(`[MUSIC ERROR] Gagal mengirim notifikasi playback di guild ${guildId}:`, sendError);
    });
  }
}

function createGuildQueue(guildId) {
  const state = {
    player: createAudioPlayer({
      behaviors: { noSubscriber: NoSubscriberBehavior.Pause }
    }),
    currentTrack: null,
    tracks: [],
    textChannel: null,
    loading: false,
    generation: 0
  };

  state.player.on(AudioPlayerStatus.Idle, () => {
    state.currentTrack = null;
    void playNext(guildId, state);
  });

  state.player.on('error', error => {
    const failedTrack = state.currentTrack;
    if (failedTrack) {
      reportPlaybackError(state, guildId, failedTrack, error);
    }
    state.currentTrack = null;
    state.generation += 1;
    state.player.stop(true);
    void playNext(guildId, state);
  });

  guildQueues.set(guildId, state);
  return state;
}

async function playNext(guildId, state) {
  if (state.loading || state.currentTrack) return;

  state.loading = true;
  try {
    while (state.tracks.length > 0) {
      const track = state.tracks.shift();
      const generation = state.generation;
      state.currentTrack = track;

      try {
        const { client } = await getYoutubeClient();
        const info = await client.getInfo(track.url);
        const { chooseFormat, Quality } = await youtubeApi;
        const format = chooseFormat(info.formats, {
          quality: Quality.HighestAudio,
          filter: {
            hasAudio: true,
            hasVideo: false,
            audioCodec: 'opus',
            container: 'webm'
          }
        });
        const audioStream = client.download(info, {
          format,
          highWaterMark: 1 << 25
        });

        if (generation !== state.generation) {
          audioStream.destroy();
          state.currentTrack = null;
          return;
        }

        state.player.play(createAudioResource(audioStream, { inputType: StreamType.WebmOpus }));
        return;
      } catch (error) {
        if (generation !== state.generation) return;
        state.currentTrack = null;
        reportPlaybackError(state, guildId, track, error);
      }
    }
  } finally {
    state.loading = false;
    if (state.tracks.length > 0 && !state.currentTrack) {
      void playNext(guildId, state);
    }
  }
}

async function enqueueTrack(guildId, track, connection, textChannel) {
  let state = guildQueues.get(guildId);
  if (!state) {
    state = createGuildQueue(guildId);
  }

  if (state.tracks.length >= MAX_QUEUE_SIZE) {
    throw new Error(`Antrean penuh. Maksimal ${MAX_QUEUE_SIZE} lagu dapat menunggu.`);
  }

  connection.subscribe(state.player);
  state.textChannel = textChannel;
  const position = state.tracks.length + (state.currentTrack || state.loading ? 1 : 0);
  state.tracks.push(track);
  void playNext(guildId, state);
  return position;
}

function getMusicQueue(guildId) {
  const state = guildQueues.get(guildId);
  return state
    ? { currentTrack: state.currentTrack, tracks: [...state.tracks] }
    : { currentTrack: null, tracks: [] };
}

function getMusicPlaybackState(guildId) {
  const state = guildQueues.get(guildId);
  const status = state?.player.state.status;
  return {
    hasCurrentTrack: Boolean(state?.currentTrack),
    isPlaying: status === AudioPlayerStatus.Playing,
    isPaused: status === AudioPlayerStatus.Paused
  };
}

function subscribeMusicPlayer(guildId, connection) {
  const state = guildQueues.get(guildId);
  if (!state) return false;

  connection.subscribe(state.player);
  return true;
}

function pauseTrack(guildId) {
  const state = guildQueues.get(guildId);
  if (!state || !state.currentTrack || state.player.state.status !== AudioPlayerStatus.Playing) {
    return false;
  }

  return state.player.pause();
}

function resumeTrack(guildId) {
  const state = guildQueues.get(guildId);
  if (!state || !state.currentTrack || state.player.state.status !== AudioPlayerStatus.Paused) {
    return false;
  }

  return state.player.unpause();
}

function skipTrack(guildId) {
  const state = guildQueues.get(guildId);
  if (!state || !state.currentTrack) return false;

  state.generation += 1;
  state.currentTrack = null;

  if (!state.loading) {
    state.player.stop(true);
    void playNext(guildId, state);
  }
  return true;
}

function stopMusic(guildId) {
  const state = guildQueues.get(guildId);
  if (!state || (!state.currentTrack && state.tracks.length === 0 && !state.loading)) return false;

  state.generation += 1;
  state.tracks.length = 0;
  state.currentTrack = null;
  state.player.stop(true);
  return true;
}

function destroyMusic(guildId) {
  const state = guildQueues.get(guildId);
  if (!state) return;

  state.generation += 1;
  state.tracks.length = 0;
  state.currentTrack = null;
  state.player.stop(true);
  state.player.removeAllListeners();
  guildQueues.delete(guildId);
}

module.exports = {
  destroyMusic,
  enqueueTrack,
  getMusicPlaybackState,
  getMusicQueue,
  pauseTrack,
  resolveTrack,
  resumeTrack,
  skipTrack,
  stopMusic,
  subscribeMusicPlayer
};
