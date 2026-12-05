import { randomUUID } from "node:crypto";
import express from 'express';
import { config } from "./config/env.ts";
import {limits} from './config/limits.ts'
import {pool} from './db/index.ts';
import { errorHandler,HttpError } from "./lib/errors.ts";
import { limiter } from "./lib/rate-limit.ts";
import { csrfGuard,securityHeaders } from "./lib/security.ts";
import { sessionMiddleware } from "./lib/session.ts";
import { logger } from "./logger.ts";
import { attachUser } from "./modules/auth/api.ts";
import {router as auth} from './modules/auth/index.ts';
import {router as directory} from './modules/directory/index.ts';
import {hooks,router as intake}from './modules/intake/index.ts';
import {router as profile}from './modules/profile/index.ts';
import {router as review}from './modules/review/index.ts';

export function createApp():express.Express{
    const app = express();
    app.disable('x-powered-by');
    app.set('trust proxy',config.trustProxy);
    app.use(securityHeaders);
    app.use((req,res,next)=>{
        const t = Date.now();
        res.on('finish',()=> logger.info({
            method:req.method,
            path:req.path,
            status:res.statusCode,
            ms:Date.now()-t
        },'req'));
        next();
    });
    app.use(express.static(config.isProd ? 'dist/client' : 'public',{
        maxAge:'7d',
        index:false
    }));
    app.get('/healthz',(_req,res)=>void res.send('ok'));
    app.get('/readyz',async(_req,res)=>{
        try{
            await pool.query('select 1');
            res.send('ready');
        }catch{
            res.status(503).send('database unavailable');
        }
    });
    app.use('/hooks', limiter('hooks', limits.rate.hooks), hooks);
    app.use(limiter('web',limits.rate.web));
    app.use(sessionMiddleware,csrfGuard,express.urlencoded({
        extended:false,
        limit:'100kb'
    }),attachUser);
    app.use('/auth',limiter('auth',limits.rate.auth),auth);
    app.use('/admin',review);
    app.use(intake,profile,directory);
    app.use(()=>{throw new HttpError(404,'Not found');});
    app.use(errorHandler((fields,msg)=>logger.error(fields,msg),config.isProd,()=>randomUUID().slice(0,8)));
    return app;
}
