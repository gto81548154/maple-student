import {test} from "node:test";
import assert from "node:assert/strict";
import {signalReport} from "../src/state/appDiagnostics.mjs";
test("device-local signal status, interruptions and recovery",()=>{
 let r=signalReport(null,"link",10);
 assert.equal(r.lastOK,null);
 r=signalReport(r,200,20);
 for(const code of [400,403,405,503,429,"timeout","network","format","browser"]){
   r=signalReport(r,code,30);
   assert.equal(r.lastOK,20);
   assert.equal(r.status,Number.isInteger(code)?code:null);
 }
 assert.equal(signalReport(r,200,40).lastOK,40);
 assert.equal(JSON.stringify(signalReport(null,"private-string")).includes("private-string"),false);
});
