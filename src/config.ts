import { config } from 'dotenv';
config();

function port(name: string, fallback: number): number {
    const value = Number(process.env[name] || fallback);
    if (!Number.isInteger(value) || value < 1 || value > 65535) {
        throw new Error(`${name} must be a port number from 1 to 65535.`);
    }
    return value;
}

export const minecraft = {
    host: process.env.MC_HOST || '129.159.148.234',
    port: port('MC_PORT', 25565),
    rconPort: port('RCON_PORT', 25575),
    rconPassword: process.env.RCON_PASSWORD || ''
};

/** Role ids in the GammaCraft server. Set these in .env to use the bot elsewhere. */
export const roles = {
    member: process.env.MEMBER_ROLE_ID || '1392928339924357183',
    muted: process.env.MUTED_ROLE_ID || '1393957700827611247',
    admin: process.env.ADMIN_ROLE_ID || '1392586826413379695'
};
