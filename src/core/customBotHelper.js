/**
 * Fetch an image URL or attachment URL into a Buffer for Discord's `editMe`.
 * @param {string} url
 * @returns {Promise<Buffer>}
 */
async function fetchImageBuffer(url) {
  if (!/^https?:\/\//i.test(url)) {
    throw new Error('Image URL must start with `http://` or `https://`.');
  }
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch image (HTTP ${res.status}).`);
  }
  const contentType = res.headers.get('content-type') || '';
  if (contentType && !contentType.startsWith('image/')) {
    throw new Error('The provided URL does not point to an image.');
  }
  const arr = await res.arrayBuffer();
  if (arr.byteLength > 8 * 1024 * 1024) {
    throw new Error('Image is too large (max 8 MB).');
  }
  return Buffer.from(arr);
}

/**
 * Resolve image input from either an Attachment option or a URL string option.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 * @returns {Promise<Buffer | null>}
 */
async function resolveImageInput(interaction) {
  const attachment = interaction.options.getAttachment('image');
  const url = interaction.options.getString('url')?.trim();

  if (attachment) {
    if (attachment.contentType && !attachment.contentType.startsWith('image/')) {
      throw new Error('Uploaded attachment must be an image (PNG, JPG, WEBP, GIF).');
    }
    return fetchImageBuffer(attachment.url);
  }

  if (url) {
    return fetchImageBuffer(url);
  }

  return null;
}

module.exports = {
  fetchImageBuffer,
  resolveImageInput,
};
