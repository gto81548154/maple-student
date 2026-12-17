import {motherTitle} from "./motherTitles.mjs";
import {yes24Cover} from "./yes24Cover.mjs";

// 공용 상품 대표 사진에 부록이 함께 찍힌 네 권. 같은 판의 앞표지 두 곳만 사용한다.
const fronts=new Map([
  ["115027703",["https://image.yes24.com/YES24ViewerDatas/Z1151_LT/A11503/B115028/115027703_L/a8ysfu1hyfde6chr25.jpg",
    "https://file.etoos.com/book/e_book/book/b30393/1.jpg"]],
  ["118676783",["https://image.yes24.com/YES24ViewerDatas/Z1187_LT/A11868/B118677/118676783_L/e12u8jwxlqrq5uvm01.jpg",
    "https://file.etoos.com/book/e_book/book/b31198/1.jpg"]],
  ["195811431",["https://image.yes24.com/YES24ViewerDatas/Z1959_LT/A19582/B195812/195811431_L/f_trb1xk6crg1uw7fz.jpg",
    "https://file.etoos.com/book/e_book/book/b34904/1.jpg"]],
  ["138744558",["https://image.yes24.com/YES24ViewerDatas/Z1388_LT/A13875/B138745/138744558_L/f_cbsf2qmo0y751fe6.jpg",
    "https://file.etoos.com/book/e_book/book/b32604/1.jpg"]],
]);

// 중3과 고3은 2015 개정, 나머지는 2022 개정. 연도나 저자가 다르면 추측하지 않는다.
export const schoolTitles=[
  ["중1-YBM-박준언","26301"],
  ["중1-YBM-김은형","26302"],
  ["중1-동아-윤정미","26305"],
  ["중1-능률-김기택","26307"],
  ["중2-능률-김기택","26311"],
  ["중2-YBM-김은형","26313"],
  ["중2-YBM-박준언","26314"],
  ["중2-동아-윤정미","26315"],
  ["중3-YBM-박준언","11335"],
  ["중3-동아-윤정미","11339"],
  ["고1-공통영어1-YBM-박준언","46211"],
  ["고1-공통영어1-YBM-김은형","46212"],
  ["고1-공통영어1-능률-오선영","46218"],
  ["고1-공통영어1-능률-민병천","46219"],
  ["고1-공통영어2-YBM-박준언","46221"],
  ["고1-공통영어2-YBM-김은형","46222"],
  ["고1-공통영어2-능률-오선영","46228"],
  ["고1-공통영어2-능률-민병천","46229"],
  ["고2-영어1-능률-오선영","46234"],
  ["고2-영어1-YBM-박준언","46237"],
  ["고2-영어2-능률-오선영","46244"],
  ["고2-영어2-YBM-박준언","46247"],
  ["고3-영어독해와작문-YBM-신정현","12431"],
  ["고1-공통영어1-미래엔-김성연","lzj38qai-BJh8l49Hpk"],
  ["고1-공통영어2-미래엔-김성연","lzj3a2ed-26udd7FL3L"],
  ["고2-영어1-미래엔-김성연","lzj3c2p5-62Aa2Z3U51"],
  ["고2-영어2-미래엔-김성연","lzj3d10i-1BKL0Xm98h"],
];
const clean=s=>String(s||"").normalize("NFKC").toLowerCase().replace(/[-\s_·()[\].]/g,"");
function schoolKey(name){
  return clean(name).replace(/^(내신)?교과서/,"").replace(/와이비엠/,"ybm")
    .replace(/(?:ne|엔이)능률(?:교육)?/,"능률").replace("동아출판","동아")
    .replace(/^중(?:학교|학)?영어([123])/,"중$1")
    .replace(/^중(?:학교)?([123])(?:학년)?영어\1?/,"중$1").replace(/영어ii/,"영어2").replace(/영어i/,"영어1");
}
const school=new Map();
for(const [name,code] of schoolTitles){
  const rev=/^[중고]3/.test(name)?"2015":"2022";
  const key=schoolKey(name);
  const url=code.includes("-")?"https://h.m-teacher.co.kr/pages/api/file/view/FILE-"+code
    :"https://www.ktbookmall.com/images/TextBookImage/thumbnail/"+code+"_1.gif";
  const keys=[key];
  if(key.startsWith("고")) keys.push(key.slice(2));
  if(key==="고3영어독해와작문ybm신정현")keys.push("고3영어독해와작문ybm신");
  for(const k of keys){
    school.set(k,url);
    for(const r of [rev,rev.slice(2)]){
      school.set(r+"개정"+k,url);school.set(k+r+"개정",url);
    }
  }
}

// 표지의 대비 연도 기준. 학년·색이 같아도 다른 연도와 SE는 따로 고른다.
export const motherBooks=[
  [2027,"4048","빨간책",1,"3개년",12,"","a1d3ac854a8af519d46f8c90bdc692ca.JPG"],
  [2027,"4049","빨간책",2,"3개년",12,"","89f2264db8f82803768638605e7bb377.JPG"],
  [2027,"3876","빨간책",3,"",30,"","6dc8a352fd5443280e2ece7ec9551574.jpg"],
  [2027,"4029","빨간책",3,"",30,"SE","84b563b9298270f9e676054fec0b997f.jpg"],
  [2027,"4052","노란책",1,"20분",24,"","1b4eda8363cae23c21ec06c359f779d6.jpg"],
  [2027,"4053","노란책",2,"20분",24,"","4a131c8fc62258bb84a919b3e1fb6a0f.jpg"],
  [2027,"3879","노란책",3,"20분",24,"","1775a233c3e07daba501119b4de46897.jpg"],
  [2027,"3882","파란책",3,"고난도 20분",24,"","4efd1944d09b4fc200c10c70a8865cd5.jpg"],
].map(([year,id,color,grade,kind,count,edition,file])=>({
  id,color,grade,count,year,
  name:["마더텅",color,year,"고"+grade,kind==="3개년"?"":kind,count+"회",edition].filter(Boolean).join(" "),
  detail:[kind,count+"회",edition].filter(Boolean).join(" "),
  url:"https://www.toptutor.co.kr/data/file/"+file
}));
const mothers=new Map(motherBooks.map(b=>[motherTitle(b.name).key,b]));
export function motherFor(name){
  return mothers.get(motherTitle(name)?.key);
}
export function bookPictures(book,label){
  if(label==="내신 교과서"){
    const src=school.get(schoolKey(book?.name));
    return src?[src]:[];
  }
  if(label==="독해"){
    const item=motherFor(book?.name);
    if(item)return [item.url];
  }
  const product=yes24Cover(book,label);
  if(!product)return [];
  return fronts.get(product.split("/").at(-2))||[product];
}
