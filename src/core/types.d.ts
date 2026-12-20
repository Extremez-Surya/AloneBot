import type {
  ChatInputCommandInteraction,
  Guild,
  GuildMember,
  PermissionsString,
  User,
} from 'discord.js';
import type { BotClient } from './BotClient';

export interface BotConfig {
  clientToken: string;
  clientPrefix?: string;
  developerIds: string[];
  supportUrl?: string;
  voteUrls?: {
    topgg?: string;
    dbl?: string;
  };
  websiteUrl?: string;
  pexelsKey?: string;
  lavalink?: any;
  spotify?: {
    clientId?: string;
    clientSecret?: string;
  };
}

export type UIColor =
  | 'none'
  | 'blue'
  | 'green'
  | 'red'
  | 'yellow'
  | 'purple'
  | 'orange'
  | 'pink'
  | 'gray'
  | `#${string}`;

export interface EmbedFieldInput {
  /** Field heading */
  name: string;
  /** Field value/text */
  value: string | number;
  /** Side-by-side layout (default: true) */
  inline?: boolean;
}

export interface EmbedUIInput {
  /** (Optional) Embed heading — at least title, description, or fields is required */
  title?: string;
  /** (Optional) Main body text — supports Discord markdown */
  description?: string;
  /** (Optional) Left border color ('blue', 'green', 'red', 'none', or '#hex') */
  color?: UIColor;
  /** (Optional) Key-value list: [{ name: 'Label', value: 'Text', inline: true }] */
  fields?: EmbedFieldInput[];
  /** (Optional) Small bottom footer text */
  footer?: string;
  /** (Optional) Small top-right corner image URL */
  thumbnail?: string;
  /** (Optional) Large bottom image URL */
  image?: string;
  /** (Optional) true = sirf command chalane wale ko dikhega */
  secret?: boolean;
  /** (Optional) true = mentions (@user/@role) dikhenge lekin kisi ko ping nahi jayega */
  noPing?: boolean;
  /** (Optional) Embed Author */
  author?: {
    name: string;
    iconURL?: string;
  };
  /** (Optional) Embed Timestamp */
  timestamp?: Date;

}

export type ContainerBlockInput =
  | string
  | '---'
  | {
    /** Text content (supports markdown like ## Heading, **bold**) */
    text: string;
    /** Optional thumbnail URL on the right */
    thumbnail?: string;
  }
  | {
    /** Add a divider line */
    separator: true;
    /** Show visible divider line (default: true) */
    divider?: boolean;
    /** Spacing size: 'small' | 'large' */
    spacing?: 'small' | 'large';
  };

export interface ButtonInput {
  /** Unique button ID (e.g. 'help:home:123') — required unless `url` is set */
  id?: string;
  /** External URL (turns button into a Link button) */
  url?: string;
  /** Text shown on the button */
  label: string;
  /** Button color style ('primary' | 'secondary' | 'success' | 'danger') */
  style?: 'primary' | 'secondary' | 'success' | 'danger' | (string & {});
  /** Optional emoji */
  emoji?: string;
  /** Disable the button */
  disabled?: boolean;
}

export interface DropdownOptionInput {
  /** Option title */
  label: string;
  /** Internal value returned when selected */
  value: string;
  /** Short subtitle */
  description?: string;
  /** Optional emoji */
  emoji?: string;
  /** Pre-selected by default */
  default?: boolean;
}

export interface DropdownInput {
  /** Unique dropdown ID (e.g. 'help:category:123') */
  id: string;
  /** Placeholder text before selection */
  placeholder?: string;
  /** Options list (max 25) */
  options: DropdownOptionInput[];
}

export interface ContainerV2Input {
  /** (Optional) Heading at top — at least title, description, fields, or blocks is required */
  title?: string;
  /** (Optional) true = title ke niche divider line add hogi */
  divider?: boolean;
  /** (Optional) Main body text — supports Discord markdown */
  description?: string;
  /** (Optional) Key-value list: [{ name: 'Label', value: 'Text' }] */
  fields?: EmbedFieldInput[];
  /** (Optional) Right-side thumbnail image URL */
  thumbnail?: string;
  /** (Optional) Small bottom footer text */
  footer?: string;
  /** (Optional) Accent bar color — omit or 'none' for NO color bar */
  color?: UIColor;
  /** (Optional) Banner image URL or local file path shown inside the container */
  image?: string;
  /** (Optional) true = container blur/spoiler mein hide hoga */
  spoiler?: boolean;
  /** (Optional) true = sirf command chalane wale ko dikhega */
  secret?: boolean;
  /** (Optional) true = mentions (@user/@role) dikhenge lekin kisi ko ping nahi jayega */
  noPing?: boolean;
  /** (Optional) Dropdown menu inside the container */
  dropdown?: DropdownInput;
  /** (Optional) Buttons row inside the container */
  buttons?: ButtonInput[];
  /** (Optional) Multiple button rows inside the container */
  buttonRows?: ButtonInput[][];
  /** (Optional) Buttons row placed OUTSIDE the container card */
  externalButtons?: ButtonInput[];
  /** (Optional) Advanced multi-section blocks: ['Text', '---', { text, thumbnail }] */
  blocks?: ContainerBlockInput[];
}

export interface TextUIInput {
  /** (Required) Plain text message to send */
  text: string;
  /** (Optional) true = sirf command chalane wale ko dikhega */
  secret?: boolean;
  /** (Optional) true = mentions (@user/@role) dikhenge lekin kisi ko ping nahi jayega */
  noPing?: boolean;
}

export interface ReplyPayloadInput {
  /** Plain text message */
  text?: string;
  /** Classic Discord Embed UI */
  embed?: EmbedUIInput;
  /** Modern Discord Components V2 Container UI */
  container?: ContainerV2Input;
  /** Hide reply so only the command user sees it */
  secret?: boolean;

  // Shorthand Embed properties
  title?: string;
  description?: string;
  color?: UIColor;
  fields?: EmbedFieldInput[];
  footer?: string;
  thumbnail?: string;
  image?: string;
}

export type ReplyInput = string | ReplyPayloadInput;

export interface CommandOptionInput {
  /** Option name (lowercase, no spaces) */
  name: string;
  /** Short description shown in Discord */
  description: string;
  /** Input type */
  type?: 'text' | 'number' | 'user' | 'channel' | 'role' | 'boolean';
  /** Whether the user must provide this option */
  required?: boolean;
}

export interface CommandOptionsReader {
  /** Read a text input */
  text: (name: string) => string | null;
  /** Read a whole number input */
  number: (name: string) => number | null;
  /** Read a mentioned/selected user */
  user: (name: string) => User | null;
  /** Read a server member */
  member: (name: string) => GuildMember | null;
  /** Read a selected channel */
  channel: (name: string) => ReturnType<ChatInputCommandInteraction['options']['getChannel']>;
  /** Read a selected role */
  role: (name: string) => ReturnType<ChatInputCommandInteraction['options']['getRole']>;
  /** Read a true/false switch */
  boolean: (name: string) => boolean | null;
}

export interface CommandContext {
  /** Send a modern Container V2 card */
  sendContainer: (ui: ContainerV2Input) => Promise<any>;
  /** Send a classic Embed card */
  sendEmbed: (ui: EmbedUIInput) => Promise<any>;
  /** Send a simple text message (pass string or { text, secret }) */
  sendText: (input: string | TextUIInput, secret?: boolean) => Promise<any>;
  /** Universal reply (accepts text, embed, or container) */
  reply: (content: ReplyInput) => Promise<any>;
  /** Edit an already sent reply */
  edit: (content: ReplyInput) => Promise<any>;
  /** WebSocket ping in ms */
  ping: number;
  /** Command response time in ms */
  roundtrip: number;
  /** User who ran the command */
  user: User;
  /** Server member who ran the command */
  member: GuildMember | null;
  /** Server where command was used */
  guild: Guild | null;
  /** Read command options easily */
  options: CommandOptionsReader;
  /** Bot client instance (includes client.loaded, client.commands, client.logger) */
  client: BotClient;
  /** Raw Discord interaction */
  interaction: ChatInputCommandInteraction;
}

export interface ActionContext {
  /** Action name from customId (e.g. 'help:home:123' -> 'home') */
  action: string;
  /** Selected value for dropdowns */
  value: string | null;
  /** Owner user ID if included as 3rd part of customId */
  ownerId: string | null;
  /** Update the current message with a new Container V2 */
  updateContainer: (ui: ContainerV2Input) => Promise<any>;
  /** Edit the message after deferUpdate() */
  edit: (content: ReplyInput) => Promise<any>;
  /** Delete/close the current message */
  close: () => Promise<any>;
  /** Send a reply (e.g. secret warning) */
  reply: (content: ReplyInput) => Promise<any>;
  /** Send a simple text message */
  sendText: (input: string | TextUIInput, secret?: boolean) => Promise<any>;
  /** User who clicked the button/dropdown */
  user: User;
  /** Server where action happened */
  guild: Guild | null;
  /** Bot client instance */
  client: BotClient;
  /** Raw interaction */
  interaction: any;
}

export interface DefineCommandConfig {
  /** Slash command name (lowercase, no spaces) */
  name: string;
  /** Command description shown in Discord */
  description: string;
  /** Category folder override (auto-detected from folder by default) */
  category?: string;
  /** Cooldown in seconds */
  cooldown?: number;
  /** Restrict command to bot developers only */
  devOnly?: boolean;
  /** Restrict command to Premium users/servers (and bot developers) */
  premiumOnly?: boolean;
  /** Permissions required for the user */
  userPermissions?: PermissionsString[];
  /** Permissions required for the bot */
  botPermissions?: PermissionsString[];
  /** Command input options */
  options?: CommandOptionInput[];
  /** Function that runs when the command is executed. Tip: type `bot.` inside to see all helpers! */
  run: (bot: CommandContext) => Promise<void> | void;
  /** Optional handler for buttons/dropdowns whose id starts with `<commandName>:` */
  onAction?: (bot: ActionContext) => Promise<void> | void;
}
