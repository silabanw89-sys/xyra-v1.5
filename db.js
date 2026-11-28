const mysql = require('mysql2/promise');
require('dotenv').config();

const dbEnabledSetting = process.env.DB_ENABLED?.trim();
const databaseEnabled = /^(1|true|yes|on)$/i.test(dbEnabledSetting || 'false');
if (dbEnabledSetting && !/^(1|true|yes|on|0|false|no|off)$/i.test(dbEnabledSetting)) {
  console.warn('[DATABASE CONFIG] DB_ENABLED tidak dikenali; database dinonaktifkan. Gunakan true atau false.');
}
const dbHost = (process.env.DB_HOST || 'localhost').trim();
const dbPort = Number(process.env.DB_PORT || 3306);
const validDbPort = Number.isInteger(dbPort) && dbPort >= 1 && dbPort <= 65535;

const pool = mysql.createPool({
  host: dbHost,
  port: dbPort,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'xyrabot',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

function describeDatabaseError(error) {
  if (!databaseEnabled) {
    return 'Database dinonaktifkan (DB_ENABLED=false). Voice Lock hanya berlaku selama proses bot berjalan; aktifkan database untuk menyimpan lock secara permanen.';
  }

  if (!validDbPort) {
    return 'DB_PORT tidak valid. Isi angka antara 1 dan 65535 pada konfigurasi hosting.';
  }

  const endpoint = `${dbHost}:${dbPort}`;
  const errors = [error, ...(Array.isArray(error?.errors) ? error.errors : [])];
  const isConnectionRefused = errors.some(item => item?.code === 'ECONNREFUSED');
  const isLoopback = ['localhost', '127.0.0.1', '::1'].includes(dbHost.toLowerCase());

  if (isConnectionRefused && isLoopback) {
    return `MySQL menolak koneksi di ${endpoint}. Dalam container hosting, localhost adalah container bot; isi DB_HOST dengan hostname database dari panel hosting dan DB_PORT dengan port database.`;
  }

  if (isConnectionRefused) {
    return `MySQL menolak koneksi ke ${endpoint}. Pastikan database aktif, hostname/port benar, dan koneksi antar-container diizinkan.`;
  }

  return `Operasi MySQL gagal pada ${endpoint}${error?.code ? ` (${error.code})` : ''}. Periksa konfigurasi dan log database.`;
}

function isDatabaseEnabled() {
  return databaseEnabled;
}

/**
 * Menyimpan status Permanent Voice Lock saat /join dipanggil
 */
async function setVoiceLock(guildId, channelId, userId) {
  const query = `
    INSERT INTO guild_settings 
      (guild_id, voice_channel_id, voice_lock_enabled, twentyfour_seven, joined_by, last_voice_joined_at)
    VALUES (?, ?, 1, 1, ?, NOW())
    ON DUPLICATE KEY UPDATE
      voice_channel_id = VALUES(voice_channel_id),
      voice_lock_enabled = 1,
      twentyfour_seven = 1,
      joined_by = VALUES(joined_by),
      last_voice_joined_at = NOW();
  `;
  await pool.execute(query, [guildId, channelId, userId]);
}

/**
 * Mematikan Permanent Voice Lock saat /leave dipanggil
 */
async function clearVoiceLock(guildId) {
  const query = `
    UPDATE guild_settings
    SET voice_channel_id = NULL,
        voice_lock_enabled = 0,
        twentyfour_seven = 0,
        joined_by = NULL
    WHERE guild_id = ?;
  `;
  await pool.execute(query, [guildId]);
}

/**
 * Mengambil seluruh guild yang memerlukan auto-reconnect saat startup
 */
async function getActiveVoiceLocks() {
  const query = `
    SELECT guild_id, voice_channel_id 
    FROM guild_settings 
    WHERE voice_lock_enabled = 1 AND voice_channel_id IS NOT NULL;
  `;
  const [rows] = await pool.execute(query);
  return rows;
}

module.exports = {
  pool,
  describeDatabaseError,
  isDatabaseEnabled,
  setVoiceLock,
  clearVoiceLock,
  getActiveVoiceLocks
};
