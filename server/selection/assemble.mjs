// node assemble.mjs <source.json> <private-accounts.json> < worker.js > review-worker.mjs
// Run only on an isolated machine. Never commit the worker or account map.
import {readFileSync} from 'node:fs';
import {prepare,readBooks} from './prepare.mjs';
const [source,accountFile]=process.argv.slice(2);
const accounts=JSON.parse(readFileSync(accountFile,'utf8').replace(/^\uFEFF/,''));
process.stdout.write(prepare(readFileSync(0,'utf8'),readBooks(readFileSync(source,'utf8')),accounts));
