import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('병명 자리표시만 두 예로 읽고 일반 낱말은 그대로 읽는다',()=>{
  const spoken=[];
  const window={
    addEventListener(){},
    speechSynthesis:{getVoices:()=>[{lang:'en-US',localService:true}],speak:u=>spoken.push(u.text),cancel(){}},
    SpeechSynthesisUtterance:class{constructor(text){this.text=text;} }
  };
  const document={hidden:false,addEventListener(){}};
  runInNewContext(readFileSync(new URL('../public/voice/word.js',import.meta.url),'utf8'),{
    window,document,SpeechSynthesisUtterance:window.SpeechSynthesisUtterance,
    setTimeout(){return 1;},clearTimeout(){}
  });
  for(const key of ['have[get] a + 병명','have a fever','get a cold','have a cold','hybrid']){
    window.mapleVoice.speak(key,assert.fail);
  }
  window.mapleVoice.stop();
  assert.deepEqual(spoken,['have a cold. get a cold.','have a fever','get a cold','have a cold','hybrid']);
});
