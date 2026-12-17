// 기존 tablet/mock.cjs와 같은 SYNC_SOURCE, SYNC_PATCH 두 경로만 사용한다.
const mock = require("../tablet/mock.cjs");
const { save, students:[a,b] } = mock;
const { PNG } = require("pngjs");
function photo(color) {
  const png = new PNG({width:8, height:12});
  for (let i=0;i<png.data.length;i+=4) png.data.writeUInt32BE(color,i);
  return "data:image/png;base64," + PNG.sync.write(png).toString("base64");
}
const blue = photo(0x3468beff), gold = photo(0xf1b708ff);
const curri = {
  vocab:[
    {id:"v22",name:"워드마스터 수능 22개정",stage:5,stageVer:2,coverThumb:gold},
    {id:"v26",name:"워드마스터 수능 26개정",stage:5,stageVer:2,coverThumb:blue},
    {id:"v1",name:"단어-어휘끝-중등필수",stage:2,stageVer:2, coverThumb:"https://example.invalid/cover"},
    {id:"v2",name:"어휘끝 중등 고난도",stage:3,stageVer:2,coverThumb:"data:image/png;base64,AAAA"},
    {id:"v3",name:"워드마스터 고등 Basic",stage:4,stageVer:2,coverThumb:"data:image/png;base64,"+"A".repeat(12288)},
    {id:"v4",name:"워드마스터 하이스트",stage:7,stageVer:2,coverThumb:"data:image/svg+xml;base64,AAAA"},
  ],
  reading:[
    {id:"r3",name:"리딩그라피 3권",stage:2,stageVer:2,coverThumb:blue,answer:"private answer",mainPdf:{path:"private file"},teacher:"private staff"},
    {id:"r4",name:"리딩그라피 4권",stage:3,stageVer:2},
    {id:"r5",name:"마더텅 빨간책 2027 고3 30회 SE",stage:7,stageVer:2},
    {id:"r6",name:"독해 보충"},
    {id:"r7",name:"미배정 교재",coverThumb:gold},
  ],
  listening:[{id:"r3",name:"리스닝큐 3단계",coverThumb:gold}],
  naesin_textbook:[
    {id:"n1",name:"중2-동아-윤정미",coverThumb:gold},
    {id:"n2",name:"중2-능률-김기택",coverThumb:blue}
  ],
  syntax:[{id:"r3",name:"천일문 기본",stage:2,stageEnd:3}],
};
const video=(s,areaId,i,n=1)=>{
  const {id:bookId,name:subject}=curri[areaId][i];
  return {id:[areaId,bookId,n].join("_"),areaId,bookId,subject,studentId:s.id,
    title:subject+" "+n+"강",url:"https://www.youtube.com/watch?v=abcdefghijk"};
};
const videos=[
  video(a,"reading",0),video(a,"reading",0,2),video(a,"reading",1),video(a,"reading",2),
  video(a,"reading",3),video(a,"syntax",0),video(a,"vocab",1),video(b,"reading",4),video(b,"listening",0)
];
a.assignedBooks={vocab:["v26","v1","v2","v3","v4"]};
b.assignedBooks={vocab:["v22"],naesin_textbook:["n1"]};
b.schoolName="가상중";b.grade=2;
save("exam3",[{id:"exam",type:"내신",name:"가상중 2학기 기말",semester:2,kind:"기말",date:"2099-12-01",school:"가상중"}]);
save("examr3",{data:{"가상중2":{"2099":{"2학기 기말":{rows:[{area:"naesin_textbook",units:[3]}]}}}}});
save("stu3",[a,b]);
save("ptree3",{lanes:[{areaId:"vocab",nodes:curri.vocab.map(({id,name})=>({areaId:"vocab",bookId:id,id:"cb_vocab_"+id,name,total:50}))}]});
save("curri3",curri);
save("student_videos",videos);
module.exports={...mock,blue,gold};
