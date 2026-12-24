// 밤 12시가 지나 새로 연 앱은 서버가 알려 준 어제 출근 칸에 [퇴근]을 보여 준다. 가상 자료만 쓴다.
import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {build} from "esbuild";

const {outputFiles}=await build({stdin:{contents:'export {lateCheckinDay} from "./src/screens/teacher/TeacherCheckin.jsx";',resolveDir:process.cwd(),loader:"js"},bundle:true,write:false,format:"cjs",platform:"node",packages:"external",jsx:"automatic",define:{"import.meta.env":"{}"},
  plugins:[{name:"auth",setup(b){b.onResolve({filter:/core\/auth\.jsx$/},()=>({path:"auth",namespace:"mock"}));b.onLoad({filter:/.*/,namespace:"mock"},()=>({contents:"export const teacherUrl=x=>x;"}))}}]});
const m={exports:{}};new Function("require","module","exports",outputFiles[0].text)(createRequire(import.meta.url),m,m.exports);
const {lateCheckinDay}=m.exports;
const kst=(d,h)=>new Date(d+"T"+h+":00+09:00").toISOString(),Y="2026-12-22",T="2026-12-23",at=kst(Y,"17:00");
const day=(checkins,checkoutDay=Y)=>lateCheckinDay({checkins,checkoutDay},T);

test("어제 퇴근을 안 눌렀으면 어제 칸",()=>assert.equal(day({[Y]:{at}}),Y));
test("자정 뒤에 누른 퇴근은 그대로 보여 준다",()=>assert.equal(day({[Y]:{at,out:kst(T,"00:10")}}),Y));
test("어제 안에 퇴근했으면 오늘 칸",()=>assert.equal(day({[Y]:{at,out:kst(Y,"22:05")}}),""));
test("오늘 출근했거나, 서버가 안 알려 주면 오늘 칸",()=>{assert.equal(day({[Y]:{at},[T]:{at:kst(T,"00:20")}},T),"");assert.equal(day({[Y]:{at}},""),"");assert.equal(day({[Y]:{at}},null),"");assert.equal(lateCheckinDay(null,T),"")});
