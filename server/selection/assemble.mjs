// Local verification only. Never print a resolved worker or write it to disk.
import {readFileSync,writeFileSync} from 'node:fs';
import {readBooks,sha} from './prepare.mjs';
import {snapshot,resolveCandidate,readBase} from './candidate.mjs';
import {assertSelection} from './verify.mjs';
const [mode,source,target]=process.argv.slice(2);
if (!['--freeze','--check'].includes(mode)||!source||!target) throw Error('검사 종류와 원본 및 통합본 경로가 필요합니다.');
const worker=readBase(readFileSync(0,'utf8'));
const books=readBooks(readFileSync(source,'utf8'));
const copy=mode==='--freeze'?snapshot(worker,books):readFileSync(target,'utf8');
assertSelection(resolveCandidate(worker,copy,books,{jigak:'u1',sukje:'u2'}));
if(mode==='--freeze') writeFileSync(target,copy,{flag:'wx'});
console.log('PASS verified server candidate',sha(copy));
