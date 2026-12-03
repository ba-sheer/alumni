import {fieldError,invalid,options,profileFields} from '../../ui/components.ts';
import type {FieldKey} from '../../ui/components.ts';
import {consolePage} from '../../ui/console.ts';
import {esc} from '../../ui/html.ts';
import{pager}from'../../ui/pager.ts';
export const STATUSES = ['pending','approved','rejected','all']as const;
export const QUEUE_SORTS = ['new','old','score','repos'] as const;
export const MEMBER_STATUSES=['alumni','visitor','all']as const;
type Viewer ={admin:boolean};
type Paging ={total:number;page:number;pages:number;href:(n:number)=>string};
const when = (t:Date):string=> esc(t.toISOString().slice(0,16).replace('T',' '));
const days=(d:number|null)