const { PermissionFlagsBits } = require('discord.js');
const { getVoiceConnection } = require('@discordjs/voice');

async function getMusicVoiceContext(interaction) {
  const voiceChannel = interaction.member.voice.channel;
  if (!voiceChannel) {
    return { error: '❌ Anda harus berada di Voice Channel untuk menggunakan kontrol musik.' };
  }

  const connection = getVoiceConnection(interaction.guild.id);
  if (!connection) {
    return { error: '❌ Bot belum terhubung ke Voice Channel.' };
  }

  if (connection.joinConfig.channelId !== voiceChannel.id) {
    return { error: '❌ Anda harus berada di Voice Channel yang sama dengan bot.' };
  }

  const botMember = await interaction.guild.members.fetchMe();
  const permissions = voiceChannel.permissionsFor(botMember);
  if (!permissions?.has(PermissionFlagsBits.Connect) || !permissions.has(PermissionFlagsBits.Speak)) {
    return { error: '❌ Bot membutuhkan izin **Connect** dan **Speak** di Voice Channel.' };
  }

  return { voiceChannel, connection };
}

module.exports = { getMusicVoiceContext };
