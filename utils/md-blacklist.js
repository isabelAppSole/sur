const {Client}=require('pg');
const LIMIT=100;
function countLinks(...texts) {
    return texts.reduce((n,t)=>n+((String(t||'').match(/(?:https?:\/\/|www\.|(?:discord\.gg|discord\.com\/invite)\/)[^\s<>]+/gi)||[]).length),0);
}
async function reserve(guildId,userId,count) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL required');
    const db=new Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,query_timeout:8000});
    try {
        await db.connect();
        await db.query('BEGIN');
        await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['md:'+guildId]);
        const blocked=await db.query('SELECT 1 FROM md_blacklist WHERE guild_id=$1',[guildId]);
        if(blocked.rowCount){await db.query('COMMIT');return false;}
        await db.query("DELETE FROM md_link_usage WHERE guild_id=$1 AND created_at<=now()-interval '24 hours'",[guildId]);
        const {rows:[r]}=await db.query('SELECT COALESCE(sum(amount),0) AS total FROM md_link_usage WHERE guild_id=$1',[guildId]);
        if(Number(r.total)+count>LIMIT){
            await db.query('INSERT INTO md_blacklist(guild_id,actor_id,attempted_total) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[guildId,userId,Number(r.total)+count]);
            await db.query('COMMIT');return false;
        }
        if(count>0) await db.query('INSERT INTO md_link_usage(guild_id,amount) VALUES($1,$2)',[guildId,count]);
        await db.query('COMMIT');return true;
    } finally {await db.end().catch(()=>{});}
}
module.exports={countLinks,reserve};
