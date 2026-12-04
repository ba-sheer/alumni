import type { RequestHandler } from "express";
import helmet from "helmet";
import { config } from "../config/env.ts";
import { originAllowed } from "./origin.ts";
import { connect } from "node:http2";
const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

export const csrfGuard: RequestHandler = (req, res, next) => {
  if (SAFE.has(req.method)) return next();
  if (
    originAllowed(req.get("origin"), req.get("referer"), config.allowedOrigins)
  )
    return next();
  res.status(403).type("text").send("Cross-site request blocked.");
};
const IMG = [
  "'self'",
  "data:",
  "https://avatars.slack-edge.com",
  "https://secure.gravatar.com",
];

const BASE = {
  defaultSrc: ["'self'"],
  imgSrc: IMG,
  fontSrc: ["'self'"],
  objectSrc: ["'none'"],
  frameAncestors: ["'none'"],
  formAction: ["'self'"],
  baseUri: ["'none'"],
};

const vite = new URL(config.viteDevUrl);

const directives = config.isProd
  ? {
      ...BASE,
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      connectSrc: ["'self'"],
    }
  : {
      ...BASE,
      scriptSrc: ["'self'", vite.origin],
      styleSrc: ["'self'", "'unsafe-inline'"],
      connectSrc: ["'self'", vite.origin, `ws://${vite.host}`],
    };
export const securityHeaders: RequestHandler = helmet({
  contentSecurityPolicy: { useDefaults: false, directives },
  crossOriginEmbedderPolicy: false,
  strictTransportSecurity: config.isProd,
});
