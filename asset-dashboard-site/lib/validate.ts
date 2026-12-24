import {checkBook} from '../shared/src/capitalPlan.ts';
import { validatePlan } from '../shared/src/wealth.ts';
import { type State, validateSnapshot, validDate, normalizeCategoryNames } from './domain.ts';
import { validateFlow, validatePolicy, validateReservation, validateSettings } from '../shared/server/validation.ts';
export function validate(raw:unknown):State {
 const s=raw as State;
 if(!s||typeof s!=='object'||!['categories','snapshots','flows','reservations','policies','settings','reconciliations'].every(k=>Array.isArray((s as any)[k])))throw Error('文件不是资产数据');
 if(!s.categories.length||s.categories.length>100||s.snapshots.length>10000)throw Error('数据规模无效');
 if(s.categories.some(c=>!c.id||typeof c.name!=='string'||!['STABLE','GROWTH','CASH'].includes(c.group)||typeof c.fire!=='boolean'||typeof c.enabled!=='boolean'))throw Error('分类无效');
 if(new Set(s.categories.map(c=>c.id)).size!==s.categories.length)throw Error('分类重复');
 if(s.blueprints!==undefined)checkBook(s.blueprints);
 if(s.blueprint!==undefined)validatePlan(s.blueprint);
 for(const snap of s.snapshots)validateSnapshot(snap,s.categories);
 if(new Set(s.snapshots.map(v=>v.date)).size!==s.snapshots.length)throw Error('日期重复');
 for(const p of s.policies)if(!validDate(p.date)||![p.stable,p.cash].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||p.stable+p.cash>1||!Number.isSafeInteger(p.cap)||p.cap<0)throw Error('配置目标无效');
 for(const v of s.settings){if(!validDate(v.date)||!v.value||![v.value.salary,v.value.housing,v.value.bonus,v.value.expense].every(n=>n===null||Number.isSafeInteger(n)&&n>=0)||!(v.value.withdrawal===null||Number.isFinite(v.value.withdrawal)&&v.value.withdrawal>0&&v.value.withdrawal<=1)||!v.value.returns||Object.values(v.value.returns).some(n=>n!==null&&(!Number.isFinite(n)||n< -1||n>1)))throw Error('FIRE 参数无效');}
 for(const f of s.flows)if(!f.id||!validDate(f.date)||!Number.isSafeInteger(f.amount)||f.amount<0||!['INCOME','EXPENSE','TRANSFER'].includes(f.type))throw Error('现金流无效');
 for(const r of s.reservations)if(!r.id||!validDate(r.date)||!Number.isSafeInteger(r.amount)||r.amount<0||!s.categories.some(c=>c.id===r.source&&c.group==='CASH')||!s.categories.some(c=>c.id===r.target&&c.group==='GROWTH'))throw Error('预留无效');
 for(const r of s.reconciliations)if(!validDate(r.start)||!validDate(r.end)||r.start>=r.end)throw Error('确认区间无效');
 for(const p of s.policies)validatePolicy(p);
 for(const v of s.settings)validateSettings(v,s);
 for(const f of s.flows)validateFlow(f);
 for(const r of s.reservations)validateReservation(r,s);
 for(const r of s.reconciliations)if(!s.snapshots.some(v=>v.date===r.start)||!s.snapshots.some(v=>v.date===r.end))throw Error('确认区间缺少资产记录');
 // Screenshots remain local. The cloud holds structured data only.
 return normalizeCategoryNames({...s,snapshots:s.snapshots.map(({source,...v})=>v).sort((a,b)=>a.date.localeCompare(b.date))});
}
