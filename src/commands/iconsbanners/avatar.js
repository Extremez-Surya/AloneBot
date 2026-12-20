const { defineCommand } = require('../../core/defineCommand.js');

/**
 * @returns {import('../../core/types.js').ContainerV2Input}
 */
function buildAvatarUI(target, member, ownerId, mode = 'global') {
  const hasServerAvatar = Boolean(member?.avatar);
  const activeMode = mode === 'server' && hasServerAvatar ? 'server' : 'global';
  const source = activeMode === 'server' ? member : target;

  const isAnimated = Boolean(source.avatar?.startsWith('a_'));
  const displayUrl = source.displayAvatarURL({ size: 4096, extension: isAnimated ? 'gif' : 'png' });

  const buttons = hasServerAvatar
    ? [
      {
        id: `avatar:global:${ownerId}:${target.id}`,
        label: 'Global Avatar',
        style: 'secondary',
        emoji: '🌐',
        disabled: activeMode === 'global',
      },
      {
        id: `avatar:server:${ownerId}:${target.id}`,
        label: 'Server Avatar',
        style: 'secondary',
        emoji: '🛡️',
        disabled: activeMode === 'server',
      },
    ]
    : undefined;

  const label = activeMode === 'server' ? 'Server Avatar' : 'Global Avatar';
  const badge = isAnimated ? '  •  `NITRO GIF`' : '';

  return {
    color: '#A855F7',
    image: displayUrl,
    blocks: [`**${target.username}** — ${label}${badge}`],
    buttons,
  };
}

module.exports = defineCommand({
  name: 'avatar',
  description: 'View a user’s global or server avatar in high resolution.',
  cooldown: 3,
  options: [
    {
      name: 'user',
      description: 'User whose avatar you want to view',
      type: 'user',
      required: false,
    },
  ],

  async run(bot) {
    const target = bot.options.user('user') || bot.user;
    const member =
      bot.guild?.members.cache.get(target.id) ||
      (await bot.guild?.members.fetch(target.id).catch(() => null));

    await bot.sendContainer(buildAvatarUI(target, member, bot.user.id, 'global'));
  },

  async onAction(bot) {
    const [, mode, ownerId, targetId] = bot.interaction.customId.split(':');
    if (ownerId && bot.user.id !== ownerId) {
      return bot.sendText({
        text: 'This menu belongs to someone else. Run `/avatar` to open your own!',
        secret: true,
      });
    }

    const target = await bot.client.users.fetch(targetId).catch(() => null);
    if (!target) {
      return bot.sendText({ text: 'Could not find that user.', secret: true });
    }

    const member =
      bot.guild?.members.cache.get(target.id) ||
      (await bot.guild?.members.fetch(target.id).catch(() => null));

    await bot.updateContainer(buildAvatarUI(target, member, ownerId, mode));
  },
});
