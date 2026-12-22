// Offline packaging only. No provider API, network or deploy step.
import {readFileSync,writeFileSync,realpathSync,mkdtempSync,existsSync,unlinkSync,rmdirSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {sha,readBooks,validateAccounts} from './prepare.mjs';
import {readBase,resolveCandidate} from './candidate.mjs';
import {checkReleaseSource} from './verify.mjs';

export function buildWorker({worker,accounts},data,candidate){
  if (sha(data)!=='b3803a3b9bd9a2ae4089bc7a6579b39ed2809542a808491c94ee112314dbface')
    throw Error('단어 원본을 다시 확인하세요.');
  const code=resolveCandidate(readBase(worker),candidate,readBooks(data),validateAccounts(accounts));
  checkReleaseSource(code);
  return code;
}

// Keep private output out of shared storage, source trees and the public build.
export function writeWorker(code,root=tmpdir()){
  checkReleaseSource(code);
  const base=realpathSync(root);
  if (/(^|[\\/])(네이버|학원|개인|MYBOX|OneDrive[^\\/]*|public|dist|outputs)([\\/]|$)/i.test(base))
    throw Error('공유 또는 공개 경로입니다.');
  for(let p=base; ;p=dirname(p)){
    if (existsSync(join(p,'.git'))) throw Error('저장소 안에는 쓸 수 없습니다.');
    if (p===dirname(p)) break;
  }
  const dir=mkdtempSync(join(base,'selection-'));
  const file=join(dir,'worker.js');
  let written=false;
  try {
    writeFileSync(file,code,{encoding:'utf8',flag:'wx',mode:0o600});
    written=true;
    const result=readFileSync(file,'utf8');
    if (result!==code) throw Error('서버 파일 내용이 달라졌습니다.');
    checkReleaseSource(result);
    return {file,digest:sha(result)};
  } catch (err){
    if (written) unlinkSync(file);
    if (!existsSync(file)) rmdirSync(dir);
    throw err;
  }
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try {
    const [mode,source,template]=process.argv.slice(2);
    if (mode!=='--emit' || !source || !template || process.argv.length!==5) throw Error();
    // Only a trusted local pipe supplies the verified live source and approved ID pair.
    const payload=JSON.parse(readFileSync(0,'utf8').replace(/^\uFEFF/,''));
    if (Object.values(validateAccounts(payload.accounts)).some(id=>['u1','u2','staff-A','staff-B'].includes(id)))
      throw Error();
    const code=buildWorker(payload,readFileSync(source,'utf8'),readFileSync(template,'utf8'));
    const {file,digest}=writeWorker(code);
    console.log('LOCAL ONLY',file,digest);
  } catch {
    console.error('STOP 서버 기준판, 원본, 통합 원고, 계정 두 개와 로컬 임시 경로를 확인하세요.');
    process.exitCode=1;
  }
}
