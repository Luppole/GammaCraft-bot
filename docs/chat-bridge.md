# Minecraft chat bridge

The bridge sends messages from one Discord channel to the Minecraft chat, through RCON.

## Set it up

1. In the Minecraft server's `server.properties`, set:

   ```properties
   enable-rcon=true
   rcon.port=25575
   rcon.password=<a long random password>
   ```

2. Put the same password in the bot's `.env` as `RCON_PASSWORD`.
3. Restart the Minecraft server and the bot.
4. Run `/mcchat start` in the channel you want to connect.

`/mcchat status` shows the connected channel and whether RCON answers. `/mcchat stop` turns the bridge off. The bridge comes back by itself after a restart.

RCON traffic is not encrypted. Open its port only to the machine the bot runs on.

## Minecraft to Discord

RCON can't read the chat, so this direction needs a server plugin such as [DiscordSRV](https://github.com/DiscordSRV/DiscordSRV).
