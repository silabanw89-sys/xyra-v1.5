const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require('discord.js');
const {
  getMusicPlaybackState,
  pauseTrack,
  resumeTrack,
  skipTrack
} = require('./musicManager');
const { getMusicVoiceContext } = require('./musicUtils');

const MUSIC_CONTROL_PREFIX = 'music-control';

function createMusicControls(guildId) {
  const playback = getMusicPlaybackState(guildId);

  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${MUSIC_CONTROL_PREFIX}:play`)
        .setLabel('Play')
        .setEmoji('▶️')
        .setStyle(playback.isPaused ? ButtonStyle.Success : ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`${MUSIC_CONTROL_PREFIX}:pause`)
        .setLabel('Pause')
        .setEmoji('⏸️')
        .setStyle(playback.isPlaying ? ButtonStyle.Primary : ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`${MUSIC_CONTROL_PREFIX}:skip`)
        .setLabel('Skip')
        .setEmoji('⏭️')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(!playback.hasCurrentTrack)
    )
  ];
}

async function handleMusicButton(interaction) {
  if (!interaction.customId.startsWith(`${MUSIC_CONTROL_PREFIX}:`)) return false;

  if (!interaction.inGuild()) {
    await interaction.reply({
      content: '❌ Kontrol musik hanya dapat digunakan di dalam server.',
      ephemeral: true
    });
    return true;
  }

  const context = await getMusicVoiceContext(interaction);
  if (context.error) {
    await interaction.reply({ content: context.error, ephemeral: true });
    return true;
  }

  const action = interaction.customId.slice(MUSIC_CONTROL_PREFIX.length + 1);
  const guildId = interaction.guildId;
  let success;
  let failureMessage;

  if (action === 'play') {
    success = resumeTrack(guildId);
    failureMessage = '❌ Tidak ada lagu yang sedang dijeda untuk dilanjutkan.';
  } else if (action === 'pause') {
    success = pauseTrack(guildId);
    failureMessage = '❌ Tidak ada lagu yang sedang diputar untuk dijeda.';
  } else if (action === 'skip') {
    success = skipTrack(guildId);
    failureMessage = '❌ Tidak ada lagu yang sedang diputar untuk dilewati.';
  } else {
    await interaction.reply({
      content: '❌ Kontrol musik ini tidak dikenal. Jalankan `/play` lagi untuk membuat kontrol baru.',
      ephemeral: true
    });
    return true;
  }

  if (!success) {
    await interaction.reply({ content: failureMessage, ephemeral: true });
    return true;
  }

  await interaction.update({ components: createMusicControls(guildId) });
  return true;
}

module.exports = { createMusicControls, handleMusicButton };
