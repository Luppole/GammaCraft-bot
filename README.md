# GammaCraft Bot

The Discord bot of the GammaCraft Minecraft community. It runs levels, moderation, music and reminders, and connects Discord to the Minecraft server. Replies are mostly in Hebrew.

[![Check](https://github.com/Luppole/GammaCraft-bot/actions/workflows/check.yml/badge.svg)](https://github.com/Luppole/GammaCraft-bot/actions/workflows/check.yml)

## Commands

| Area | Commands |
| :-- | :-- |
| Levels | `/level`, `/leaderboard`, `/profile`, `/setlevelroles`, `/fixlevels` |
| Minecraft | `/mcinfo`, `/mcplayers`, `/mcstats`, `/mcskin`, `/mcserver`, `/mcchat`, `/mcrcon`, `/mcrecipe`, `/ip` |
| Music | `/play`, `/queue`, `/skip`, `/pause`, `/nowplaying`, `/volume`, `/shuffle`, `/loop`, `/stop`, `/clearqueue`, `/disconnect` |
| Moderation | `/warn`, `/mute`, `/unmute`, `/kick`, `/ban`, `/purge` |
| Community | `/giveaway`, `/poll`, `/remind`, `/schedule`, `/schedulelist`, `/schedulestop` |
| Server | `/serverinfo`, `/serverstats`, `/setupstats`, `/testwelcome`, `/ping` |
| Help | `/help`, `/commands` |

### How levels work

A message gives 20 to 35 XP, at most once every 30 seconds. Level *n* needs *n*² × 100 XP, and roles set with `/setlevelroles` are added when a member reaches their level.

### Giveaways

`/giveaway start` posts a message with a button. Members press it to join, and press it again to leave. A giveaway can have up to 20 winners and can ask for a level. When the time is up, the bot draws the winners and mentions them. Members who left the server can't win.

`/giveaway end` draws right away, and `/giveaway reroll` picks other winners. Giveaways go on after a restart, and one that ended while the bot was off is drawn when it is back.

### Minecraft server status

The bot checks the server every 5 minutes. `/mcserver create` adds a voice channel whose name shows the player count, and `/mcstats` shows uptime and player numbers for the last day and week.

## Run it

1. Create an application in the [Discord developer portal](https://discord.com/developers/applications), and turn on the **Server Members** and **Message Content** intents.
2. Copy `.env.example` to `.env` and fill in the token and ids.
3. Start the bot with Docker:

   ```bash
   docker compose up -d --build
   ```

   Or run it with Node.js 22.22.2 or later and FFmpeg installed:

   ```bash
   npm ci
   npm run build
   npm start
   ```

On Oracle Linux, `deploy.sh` installs Docker and starts the bot, and `manage.sh` has start, stop, logs, update and backup.

To connect a channel to the Minecraft chat, see [docs/chat-bridge.md](docs/chat-bridge.md).

## Data

Everything is kept in JSON files in `data/`, with no database to set up. Back up that folder to keep levels, warnings, reminders, giveaways and schedules.

The text of `/help` and `/ip` is in `resources/`.

## Develop

```bash
npm run dev        # restart on every change
npm test
npm run lint
npm run typecheck
```

Each file in `src/commands` is one command that exports `data` and `execute`. A command with buttons also exports `button`, and gives its buttons ids that start with its name, such as `giveaway:join`. The bot finds new files by itself.

## License

[GPL-3.0](LICENSE)
