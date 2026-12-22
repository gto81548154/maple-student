import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRequire } from "node:module";
import { build } from "esbuild";
import { holidayLabel, lessonLabel, movedTo } from "../src/domain/lessonLabels.mjs";

const sid = 27, from = "2026-12-28", to = "2026-12-30", holiday = { [from]: {name:"학원 방학"}, "2026-12-25":"크리스마스" };
const student = {id:sid, name:"예시", schedule:{MON:"5:00",FRI:"5:00"}};
const hidden = {studentId:sid, date:from, time:"5:00", isHidden:true, isOverride:true, pairId:"pair"};
const moved = {studentId:String(sid), date:to, time:"6:00", originalDate:from, isOverride:false, pairId:"pair"};
const extra = {studentId:sid, date:"2026-12-23", time:"4:00"};
const shifted = {...extra, date:"2026-12-29", isOverride:true};
const rows = [hidden, moved, extra, shifted];
test("실제 이동과 같은 날 시간 변경, 추가 보강, 직전보충을 구별한다", () => {
  assert.deepEqual(rows.map(r=>lessonLabel(r,rows)), ["수업 이동","수업 이동","보강","시간 변경"]);
  assert.equal(lessonLabel({...extra, supMoved:true, supOrigDate:from},rows),"보강");
  assert.equal(lessonLabel({...extra, isJikbo:true},rows),"직전보충");
  assert.equal(lessonLabel({...moved,pairId:null},rows),"수업 이동");
  assert.equal(lessonLabel({...moved,pairId:null,studentId:17},rows),"보강");
  assert.equal(movedTo(hidden,rows),moved);
  assert.equal(movedTo(hidden,[{...moved,studentId:17}]),null);
  assert.equal(holidayLabel(holiday[from]),"학원방학");
  assert.equal(holidayLabel("크리스마스"),"휴원");
  assert.equal(holidayLabel(null),"");
});
const fixed = class extends Date {constructor(...args){super(...(args.length?args:[2026,11,22,12]));}};
async function modules(src) {
  const {outputFiles}=await build({stdin:{contents:src,resolveDir:process.cwd()},platform:"node",bundle:true,packages:"external",format:"cjs",
    define:{"import.meta.env":JSON.stringify({VITE_TURSO_URL:"https://db.invalid"})},jsx:"automatic",write:false,logLevel:"silent"});
  const m={exports:{}};
  new Function("require","module","exports","Date",outputFiles[0].text)(createRequire(import.meta.url),m,m.exports,fixed);
  return m.exports;
}
const props = {student,makeups:rows,customHolidays:holiday,exams:[]};
const cell = (markup,ds) => markup.split('calendar-date="'+ds+'"')[1].split("</button>")[0].replace(/<[^>]+>/g,"").split(">").pop();

const { StudentMonthCalendar, attTag, attEntryForDay, computeTeacherDayRoster, buildTeacherDayBrief }=await modules(
  'export * from "./src/screens/calendar/StudentMonthCalendar.jsx";export * from "./src/domain/attendance.jsx";export * from "./src/domain/teacher.jsx";');
test("학생 달력과 남은 수업은 방학·휴원과 옮긴 날을 나누어 보여 준다",()=>{
  const html=renderToStaticMarkup(createElement(StudentMonthCalendar,props));
  assert.equal(cell(html,from),"28학원방학");
  assert.equal(cell(html,"2026-12-25"),"25휴원");
  assert.equal(cell(html,to),"30수업 이동");
  assert.equal(cell(html,extra.date),"23보강");
  assert.equal(cell(html,shifted.date),"29시간 변경");
  assert(!html.includes('data-student-calendar-upcoming-date="'+from+'"'));
  assert(html.includes('data-student-calendar-upcoming-date="'+to+'"'));
});
test("학원방학에도 별도로 잡은 보강은 등원 시간과 함께 남는다",()=>{
  const makeups=[{...extra,date:from}];
  const html=renderToStaticMarkup(createElement(StudentMonthCalendar,{...props,makeups}));
  assert.equal(cell(html,from),"28학원방학보강");
  assert(html.includes('data-student-calendar-upcoming-date="'+from+'"'));
  assert.equal(computeTeacherDayRoster([student],makeups,from,holiday)[0].kind,"보강");
});
test("학생 홈·선생님 명단·오늘 수업 요약은 날짜와 시각, 표시가 같다",()=>{
  const entry=ds=>attEntryForDay(student,rows,holiday,new Date(ds+"T12:00:00"));
  const roster=ds=>computeTeacherDayRoster([student],rows,ds,holiday);
  assert.equal(entry(from),null);
  assert.equal(roster(from).length,0);
  for(const [row,label] of [[extra,"보강"],[moved,"수업 이동"],[shifted,"시간 변경"]]){
    const e=entry(row.date), list=roster(row.date);
    assert.equal(attTag(e)," ("+label+")");
    assert.equal(e.time,row.time);
    assert.equal(list.length,1);
    assert.equal(list[0].kind,label);
    assert.equal(list[0].time,e.time);
    assert(buildTeacherDayBrief(list,row.date).alerts.some(a=>a.text===label));
  }
});
