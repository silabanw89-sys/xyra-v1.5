const { 
  joinVoiceChannel, 
  getVoiceConnection, 
  VoiceConnectionStatus, 
  entersState 
} = require('@discordjs/voice');
const {
  setVoiceLock,
  clearVoiceLock,
  getActiveVoiceLocks,
  isDatabaseEnabled,
  describeDatabaseError
} = require('./db');
const { subscribeMusicPlayer } = require('./musicManager');

// Map untuk menandai disconnect sengaja (via /leave) agar tidak memicu reconnect
const intentionalDisconnects = new Set();
const managedConnections = new WeakSet();

/**
 * Membuat koneksi Voice Channel dan memasang event listener reconnect
 */
async function connectToVoiceChannel(guild, channel, options = { isManualJoin: false, userId: null }) {
  const guildId = guild.id;

  // Hapus flag intentional disconnect jika ada
  intentionalDisconnects.delete(guildId);

  if (options.isManualJoin && isDatabaseEnabled()) {
    try {
      await setVoiceLock(guildId, channel.id, options.userId);
    } catch (error) {
      const databaseError = new Error(describeDatabaseError(error), { cause: error });
      databaseError.code = 'DATABASE_ERROR';
      throw databaseError;
    }
  }

  let connection;
  try {
    connection = joinVoiceChannel({
      channelId: channel.id,
      guildId: guildId,
      adapterCreator: guild.voiceAdapterCreator,
      selfDeaf: true,
      selfMute: false
    });
  } catch (error) {
    if (options.isManualJoin && isDatabaseEnabled()) {
      try {
        await clearVoiceLock(guildId);
      } catch (cleanupError) {
        console.error(`[VOICE LOCK ERROR] Gagal membersihkan lock setelah join gagal di guild ${guildId}:`, cleanupError);
      }
    }
    throw error;
  }

  subscribeMusicPlayer(guildId, connection);

  if (!managedConnections.has(connection)) {
    managedConnections.add(connection);
    connection.on('stateChange', (oldState, newState) => {
      console.log(`[VOICE] Guild ${guildId}: ${oldState.status} -> ${newState.status}`);
    });
    connection.on('error', error => {
      console.error(`[VOICE ERROR] Koneksi voice gagal di guild ${guildId}:`, error);
    });

    connection.on(VoiceConnectionStatus.Disconnected, async () => {
      if (intentionalDisconnects.has(guildId)) {
        connection.destroy();
        return;
      }

      try {
        await Promise.race([
          entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
          entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
        ]);
      } catch (error) {
        const botMember = await guild.members.fetchMe().catch(() => null);
        const channelId = connection.joinConfig.channelId;
        const targetChannel = await guild.channels.fetch(channelId).catch(() => null);

        if (!targetChannel || !botMember || !targetChannel.permissionsFor(botMember).has(['Connect', 'Speak'])) {
          console.error(`[VOICE LOCK ERROR] Bot kehilangan izin voice pada guild ${guildId}. Auto-reconnect dihentikan.`);
          connection.destroy();
          return;
        }

        console.warn(`[VOICE LOCK] Terputus tak disengaja di ${guild.name}. Mencoba reconnect...`, error.message);
        setTimeout(() => {
          if (!intentionalDisconnects.has(guildId)) {
            connectToVoiceChannel(guild, targetChannel, { isManualJoin: false })
              .catch(reconnectError => {
                console.error(`[VOICE LOCK ERROR] Gagal reconnect di guild ${guildId}:`, reconnectError);
              });
          }
        }, 3000);
      }
    });
  }

  return connection;
}

/**
 * Memutus koneksi voice secara permanen (melalui /leave)
 */
async function leaveVoiceChannel(guild) {
  const guildId = guild.id;
  intentionalDisconnects.add(guildId);

  const connection = getVoiceConnection(guildId);
  if (connection) {
    connection.destroy();
  }

  if (isDatabaseEnabled()) {
    await clearVoiceLock(guildId);
  }
}

/**
 * Memulihkan semua Voice Lock yang aktif saat bot restart/ready
 */
async function restoreVoiceConnections(client) {
  if (!isDatabaseEnabled()) {
    console.log('[VOICE LOCK] Database dinonaktifkan; melewati pemulihan Voice Lock. Bot tetap dapat digunakan tanpa persistensi.');
    return;
  }

  const activeLocks = await getActiveVoiceLocks();
  console.log(`[VOICE LOCK] Memulihkan ${activeLocks.length} koneksi voice dari database...`);

  for (const record of activeLocks) {
    try {
      const guild = await client.guilds.fetch(record.guild_id).catch(() => null);
      if (!guild) continue;

      const channel = await guild.channels.fetch(record.voice_channel_id).catch(() => null);
      if (!channel || !channel.isVoiceBased()) continue;

      const botMember = await guild.members.fetchMe();
      if (!channel.permissionsFor(botMember).has(['Connect', 'Speak'])) {
        console.warn(`[VOICE LOCK] Izin tidak cukup di Guild ${guild.id}, melewati auto-join.`);
        continue;
      }

      await connectToVoiceChannel(guild, channel, { isManualJoin: false });
      console.log(`[VOICE LOCK] Berhasil rejoin ke ${channel.name} (${guild.name})`);
    } catch (err) {
      console.error(`[VOICE LOCK ERROR] Gagal me-restore koneksi di Guild ${record.guild_id}:`, err.message);
    }
  }
}

module.exports = {
  connectToVoiceChannel,
  leaveVoiceChannel,
  restoreVoiceConnections,
  intentionalDisconnects
};
