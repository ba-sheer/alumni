import { createApp } from "./app.ts";
import { config } from "./config/env.ts";
import {close,migrate,purgeExpired} from './db/index.ts';
import { logger } from "./logger.ts";

await migrate();

const server = createApp().listen(config.port,'0.0.0.0',()=>logger.info({port:config.port},'alumni listening'));

setInterval(()=>{
    purgeExpired().catch((e:unknown)=>logger.error({msg: e instanceof Error ? e.message:'purge failed'}));
},60*60*1000).unref();
const stop = ()=>{
    setTimeout(()=>process.exit(1),10_000).unref();
    server.close(()=> void close().then(()=> process.exit(0)));
    server.closeIdleConnections();
}
process.on('SIGTERM',stop);
process.on('SIGINT',stop);
for(const ev of ['unhandledRejection','uncaughtException']as const)
    process.on(ev,e=>{logger.fatal({ev,msg:e instanceof Error ? e.message:String(e)});
process.exit(1);
})