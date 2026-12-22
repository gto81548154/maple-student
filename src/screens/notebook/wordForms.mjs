import studyWords from "./studyWords.json" with {type:"json"};
import glossary from "./glossary.json" with {type:"json"};

const lessonMaterial = "academy/misa1/neung-min/unit1/notebook";
const irregular = new Map();
for (const line of [
  "outgrow outgrew outgrown", "interweave interwove interwoven", "speedy speedier speediest", "messy messier messiest", "tricky trickier trickiest",
  "win won", "sleep slept", "wear wore worn", "sell sold", "spend spent", "forget forgot forgotten",
  "pay paid", "drive drove driven", "swim swam swum", "drink drank drunk",
  "fight fought", "mean meant", "wake woke woken", "steal stole stolen", "hide hid hidden",
  "strike struck", "rise rose risen", "arise arose arisen", "shake shook shaken", "learn learnt", "bear bore born borne",
  "grow grew grown", "feed fed", "lay laid", "throw threw thrown", "creep crept", "mislead misled",
  "ride rode ridden", "fly flew flown", "seek sought", "withdraw withdrew withdrawn", "undergo underwent undergone",
  "draw drew drawn", "become became", "understand understood",
  "be am is are was were been being", "do does did done doing", "have has had", "write wrote written", "run ran",
  "find found", "stand stood", "hear heard", "know knew known", "go went gone", "take took taken", "lose lost",
  "get got gotten", "make made", "send sent", "say said", "see saw seen", "come came", "hold held",
  "speak spoke spoken", "give gave given", "show shown", "begin began begun", "bring brought",
  "leave left", "think thought", "break broke broken", "keep kept", "lead led", "eat ate eaten",
  "fall fell fallen", "choose chose chosen", "buy bought", "catch caught", "feel felt", "build built",
  "meet met", "sit sat", "tell told", "teach taught", "hang hung", "good better best", "well better best",
  "bad worse worst", "far further furthest farther farthest", "child children", "person people",
  "man men", "woman women", "tooth teeth", "foot feet", "mouse mice", "life lives",
]) {
  const [base,...forms] = line.split(" ");
  for (const form of forms) irregular.set(form,[...(irregular.get(form)||[]),base]);
}

const adjectives = new Set("big small high low close large fast easy hard young old happy early long tall short deep weak cold strong late hot near wide safe".split(" "));

export function wordForms(surface, material, dictionary = new Map()) {
  const word = surface.toLowerCase().replace(/’/g,"'");
  const lesson = material === lessonMaterial ? glossary.lesson : {};
  const meaning = base => {
    if(Object.hasOwn(lesson,base))return lesson[base];
    if(Object.hasOwn(glossary.common,base))return glossary.common[base];
    return dictionary.get(base) || (Object.hasOwn(studyWords,base) ? studyWords[base] : "");
  };
  const bases = new Set(irregular.get(word) || []);
  if (meaning(word)) bases.add(word);
  function offer(base) { if (meaning(base)) bases.add(base); }
  if (word.endsWith("'s") && !meaning(word)) {
    const stem=word.slice(0,-2);
    offer(stem);
    for (const base of irregular.get(stem)||[]) offer(base);
  }
  if (word.endsWith("ies") || word.endsWith("ied")) offer(word.slice(0,-3)+"y");
  if (word.length>3 && !word.endsWith("ss") && word!=="news" && word.endsWith("s")) offer(word.slice(0,-1));
  if (/(?:ch|sh|[xszlo])es$/.test(word)) offer(word.slice(0,-2));
  for (const end of ["ed","ing","er","est"]) {
    if (!word.endsWith(end)) continue;
    const stem = word.slice(0,-end.length);
    if(stem.length<2)continue;
    const stems = [stem, stem+"e"];
    if (/(.)\1$/.test(stem)) stems.push(stem.slice(0,-1));
    if (stem.endsWith("i")) stems.push(stem.slice(0,-1)+"y");
    for (const base of stems) {
      if (end==="er" || end==="est") {
        if (adjectives.has(base)) bases.add(base);
      } else offer(base);
    }
  }
  const choices=[...bases].map(base => ({base,meaning:meaning(base)}));
  return choices.some(c=>c.meaning) ? choices.filter(c=>c.meaning) : choices;
}
