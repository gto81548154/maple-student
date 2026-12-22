// Only the authenticated response is exported. Inline strings also keep =, +, - and @ literal.
const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const office='application/vnd.openxmlformats-officedocument.spreadsheetml';
const columns=['종류','단계','단어','뜻','상태','원래 단계','id','마지막으로 바꾼 사람','바꾼 시각'];
const escapeXML=s=>String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const kst=t=>t?new Date(Date.parse(t)+32400000).toISOString().slice(0,19).replace('T',' '):'';
const compare=(a,b)=>a.level-b.level || a.original-b.original || (a.num??Infinity)-(b.num??Infinity) || a.id.localeCompare(b.id);
function sheet(group){
  const data=[...group.rows].sort(compare);
  const range='A1:I'+(data.length+1);
  const cols=[24,9,25,72,11,13,18,24,24].map((width,i)=>
    '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>').join('');
  const rows=[columns,...data.map(w=>[group.title,w.level,w.word,w.meaning,w.status,w.original,w.id,w.editor,kst(w.time)])];
  return xml+'<worksheet xmlns="'+main+'"><dimension ref="'+range+'"/>'+
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+
    '<cols>'+cols+'</cols><sheetData>'+rows.map((values,i)=>{
      const height=i?Math.max(26,18*Math.ceil(values[3].length/34)+8):30;
      const cells=values.map((v,c)=>{
        const addr=String.fromCharCode(65+c)+(i+1);
        const start='<c r="'+addr+'" s="'+(i===0?1:c===4?2:0)+'"';
        return typeof v==='number' ? start+'><v>'+v+'</v></c>' :
          start+' t="inlineStr"><is><t xml:space="preserve">'+escapeXML(v)+'</t></is></c>';
      }).join('');
      return '<row r="'+(i+1)+'" ht="'+height+'" customHeight="1">'+cells+'</row>';
    }).join('')+'</sheetData><autoFilter ref="'+range+'"/></worksheet>';
}
const styles=xml+'<styleSheet xmlns="'+main+'">'+
  '<fonts count="2"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="맑은 고딕"/></font></fonts>'+
  '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+
  '<fill><patternFill patternType="solid"><fgColor rgb="FF246446"/></patternFill></fill>'+
  '<fill><patternFill patternType="solid"><fgColor rgb="FFF1ECFC"/></patternFill></fill></fills>'+
  '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
  '<cellXfs count="3">'+[0,2,3].map((fill,i)=>
    '<xf numFmtId="0" borderId="0" xfId="0" fontId="'+(i===1?1:0)+'" fillId="'+fill+'" applyFill="1" applyFont="1" applyAlignment="1">'+
    '<alignment vertical="center" wrapText="1"'+(i?' horizontal="center"':'')+'/></xf>').join('')+
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
function relationships(items){
  return xml+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    items.map(([type,target],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join('')+
    '</Relationships>';
}

// Small, uncompressed ZIP package with ASCII part paths. No network dependency.
function zip(parts){
  const encoder=new TextEncoder(), local=[],directory=[];
  const crcTable=Uint32Array.from({length:256},(_,x)=>{
    for(let bit=0;bit<8;bit++) x=(x>>>1)^((x&1)?0xedb88320:0);
    return x;
  });
  const pack=(...values)=>new Uint8Array(values.flatMap(v=>Array.isArray(v)?
    [v[0],v[0]>>>8,v[0]>>>16,v[0]>>>24]:[v,v>>>8]));
  let offset=0, size=0;
  for(const [name,content] of parts){
    const data=encoder.encode(content),file=encoder.encode(name);
    let crc=0xffffffff;
    for(const n of data) crc=(crc>>>8)^crcTable[(crc^n)&255];
    const fields=[20,0,0,0,33,[~crc],[data.length],[data.length],file.length,0];
    const header=pack([0x04034b50],...fields);
    const entry=pack([0x02014b50],20,...fields,0,0,0,[0],[offset]);
    local.push(header,file,data);
    directory.push(entry,file);
    offset+=header.length+file.length+data.length;
    size+=entry.length+file.length;
  }
  const end=pack([0x06054b50],0,0,parts.length,parts.length,[size],[offset],0);
  return new Blob([...local,...directory,end],{type:office+'.sheet'});
}

export function workbook(groups){
  const files=groups.map((_,i)=>'worksheets/sheet'+(i+1)+'.xml');
  const overrides=[['workbook.xml','sheet.main'],['styles.xml','styles'],...files.map(f=>[f,'worksheet'])];
  return zip([
    ['[Content_Types].xml',xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
      '<Default Extension="xml" ContentType="application/xml"/>'+
      overrides.map(([f,t])=>'<Override PartName="/xl/'+f+'" ContentType="'+office+'.'+t+'+xml"/>').join('')+'</Types>'],
    ['_rels/.rels',relationships([['officeDocument','xl/workbook.xml']])],
    ['xl/workbook.xml',xml+'<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+
      groups.map((g,i)=>'<sheet name="'+(g.key==='jigak'?'지각 단어':'숙제 미완료 단어')+
        '" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels',relationships([...files.map(f=>['worksheet',f]),['styles','styles.xml']])],
    ['xl/styles.xml',styles],
    ...groups.map((g,i)=>['xl/'+files[i],sheet(g)])
  ]);
}
export function prepareExport(groups){
  const blob=workbook(groups);
  const name=(groups.length===2?'지각·숙제 미완료 단어 선별':groups[0].title)+' '+kst(new Date().toISOString()).slice(0,10)+'.xlsx';
  const manual=/iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
  // Safari may expire the initial tap while we fetch the authorized snapshot.
  // Offer a normal file link and call share only from a fresh user gesture.
  let share=null;
  if (manual && navigator.canShare && navigator.share && typeof File==='function') {
    try {
      const data={files:[new File([blob],name,{type:blob.type})]};
      if (navigator.canShare(data)) share=()=>navigator.share(data);
    } catch { /* The plain file link is always available. */ }
  }
  return {blob,name,manual,share,save(){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download=name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }};
}
