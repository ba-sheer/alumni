import { he } from 'zod/v4/locales';
import {el,safeHref} from '../lib/dom.ts';
type CardLink ={href:string;label:string;glyph:string};
export type Card ={
    name:string;
    avatar:string|null;
    initials:string;
    subtitle:string;
    currently:string|null;
    bio:string|null;
    skills:string[];
    links:CardLink[]
};
const isRecord =(x:unknown):x is Record<string,unknown> => typeof x === 'object'&&x!=null;
const isStr = (x:unknown):x  is string => typeof x ==='string';
const isOptStr =(x:unknown):x is string | null => x === null || isStr(x);
const isLink = (x:unknown):x is CardLink => isRecord(x) && isStr(x['href'])&& isStr(x['label'])&& isStr(x['glyph']);

export const isCard = (x:unknown): x is Card => isRecord(x)&& isStr(x['name'])&& isOptStr(x['avatar'])&& isOptStr(x['initials'])&&isStr(x['subtitle'])&& isOptStr(x['currently'])&& isOptStr(x['bio'])&&Array.isArray(x['skills'])&&x['skills'].every(isStr)&&Array.isArray(x['links'])&&x['links'].every(isLink);

export function renderCard(c:Card):DocumentFragment{
    const out = document.createDocumentFragment();
    const who = el('div','who');
    if(c.avatar?.startsWith('https://')){
        const img = el('img','avatar big');
        img.setAttribute('src',c.avatar);
        img.setAttribute('alt','');
        img.width = 48;
        img.height = 48;
        who.append(img);
    }else{
        const badge = el('span','avatar big',c.initials);
        badge.setAttribute('aria-hidden','true');
        who.append(badge);
    }
    const heading =el('div');
    heading.append(el('h2',undefined,c.name));
    if(c.subtitle) heading.append(el('p','muted',c.subtitle));
    who.append(heading);
    out.append(who);
    if(c.currently)out.append(el('p',undefined,c.currently));
    if(c.bio)out.append(el('p',undefined,c.bio));
    if(c.skills.length){
        const ul = el('ul','chips');
        for(const s of c.skills)ul.append(el('li',undefined,s));
        out.append(ul);
    }
    const links = el('div','links');
    for(const l of c.links){
        const href = safeHref(l.href);
        if(!href|| !/^[a-z0-9-]{1,40}$/.test(l.glyph))
            continue;
        const a = el('a','btn ghost');
        a.setAttribute('target','_blank');
        a.setAttribute('rel','noopener');
        const icon = el('img','ico');
        icon.setAttribute('aria-hidden','true');
        icon.width=20;
        icon.height=20;
        a.append(icon,document.createTextNode(l.label));
        links.append(a);
    }
    out.append(links);
    return out;
}