// 빨간책은 전 학년을 고3 SE의 회차별 8쪽 배열로 통일한다.
// 각 행이 OMR 한 화면이다. 첫 장과 마지막 장은 한 쪽, 중간은 펼친 두 쪽이다.
const red = [
  [[1,1,12]],
  [[2,13,20],[3,21,24]],
  [[4,25,28],[5,29,32]],
  [[6,33,36],[7,37,40]],
  [[8,41,45]],
];

export function motherPages(count,readingOnly){
  const first=readingOnly&&count===45?18:1;
  // 미니모의고사는 기존의 8문항 단위를 유지한다.
  const layout=count===45?red:Array.from({length:Math.ceil(count/8)},(_,i)=>
    [[i+1,i*8+1,Math.min((i+1)*8,count)]]);
  return layout.map(pair=>pair.filter(([,start,end])=>end>=first).map(([page,start,end])=>
    ({page,start:Math.max(first,start),end}))).filter(parts=>parts.length).map(parts=>{
      const left=parts[0],right=parts[parts.length-1];
      return {
        label:(parts.length===1?left.page:left.page+"~"+right.page)+"쪽",
        start:left.start,end:right.end,parts,
      };
    });
}

export function pageOf(spreads,number){
  const page=spreads.findIndex(s=>s.start<=number && number<=s.end);
  return page===-1?spreads.length:page;
}
