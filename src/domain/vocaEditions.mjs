// 단어 교재 안에서만 비교한다. 숫자가 들어간 다른 과정·권수는 그대로 구분한다.
export function editionFamily(name) {
  const title=String(name||"").normalize("NFKC").toLowerCase()
    .replace(/[\s_.·()（）[\]–—-]+/g,"").replace(/^(?:단어|어휘)/,"")
    .replace(/^(?:wordmaster|워마|위마)/,"워드마스터");
  const stem=title.replace(/(?:20)?\d{2}(?:(?:년도?)?개정판?|년판)/g,"");
  if(/^워드마스터(?:수능(?:2000)?|2000)$/.test(stem))return "워드마스터수능";
  return stem!==title?stem:"";
}

const key=b=>String(b.bookId??b.id);
export function editionSelection(ids,books) {
  const byId=new Map(books.map(b=>[key(b),b]));
  const families=new Map();
  for(const id of ids){
    const book=byId.get(String(id)), family=editionFamily(book?.name);
    if(family)families.set(family,book);
  }
  // 배정마다 뒤에 붙이는 기존 규칙. 다른 종류 단어장과 아직 불러오지 못한 책은 유지한다.
  return {families,ids:ids.filter(id=>{
    const winner=families.get(editionFamily(byId.get(String(id))?.name));
    return !winner||key(winner)===String(id);
  })};
}
