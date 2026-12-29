import {uiLocale} from './languages'

const zh={
  add:'添加单词',pick:'点选一个词，或输入短语。',word:'单词或短语',meaning:'意思',save:'保存学习卡',edit:'编辑学习卡',
  saved:'已保存到学习卡',duplicate:'这个词已有学习卡。',offline:'离线翻译',smart:'智能翻译',
  suggesting:'正在查找…',manual:'请填写这个词在句子中的意思。',review:'请检查译文，必要时修改。',
  deck:'语言组合',sound:'音效',dockBadge:'在程序坞图标上显示待练习的卡片数',help:'如何练习',level:(n:number)=>`第 ${n} 关`,paws:(n:number)=>`已收集 ${n} 个爪印`,
  first:'收集你的第一个词',intro:'阅读时点一下句子，选择“添加单词”，再点选想练习的词。',
  due:(n:number)=>`${n} 张卡等你练习`,next:(t:string)=>`下次复习时间为 ${t}`,ready:'都练完啦！',
  start:(n:number)=>`练习 ${n} 张卡`,extra:'自由练习',free:'自由练习不会改变复习时间，也不会增加爪印。',
  learned:(n:number,total:number)=>`${total} 个词，已掌握 ${n} 个`,words:'我的单词',fresh:'新词',learning:'学习中',known:'已掌握',now:'现在',
  prompt:'还记得它的意思吗？',reveal:'查看答案',grades:['忘了','较难','记得','很容易'],how:'回想起来有多难？',
  minutes:(n:number)=>`${n} 分钟`,days:(n:number)=>`${n} 天`,finish:'完成',nextCard:'下一个',done:'本轮完成！',
  earned:(n:number)=>`获得 ${n} 个爪印`,levelUp:'升级啦！',leave:'结束练习',progress:(n:number,total:number)=>`第 ${n} / ${total} 张`,
  cloze:'填空模式',clozePrompt:'空格里是哪个词？',
  remove:'删除学习卡',removed:'学习卡已删除',history:(n:number)=>`已练习 ${n} 次`,changed:'这张卡已更改，请重新打开。',loadError:'无法读取学习卡，请重试。',
  instructions:[
    '先回想词义再看答案。忘了就选“忘了”。想起来了，就根据难度选择其余三项。按钮下方是下次复习前的间隔。',
    '每练习一张到期卡就能获得一个爪印。集满五个就升级，答错也有奖励。',
    '隔天仍能想起、预计至少能记住一周的词会标为“已掌握”。忘记了就会更早复习。',
    '学习卡和进度只保存在本机，移除书籍后仍会保留。',
    '开启填空模式后，例句里的单词会被挖空。先回想这个词，再查看答案。例句里没有这个词的卡片保持原样。'
  ],
  backup:'备份学习卡',restore:'恢复备份',anki:'导出到 Anki',
  restored:(n:number)=>`已恢复 ${n} 张学习卡`,upToDate:'备份里的学习卡都已经在这里了。',badBackup:'这不是 SatzTatze 学习卡备份。',
  wordList:'导入单词表',listLabel:(pair:string)=>`单词 · ${pair}`,listExample:'Hund;狗\nKatze;猫',
  listHow:'每行粘贴一个单词和它的意思，用制表符、分号或逗号隔开，后面可以加例句。也可以用表格或 Anki 导出的单词表。',
  chooseList:'选择文件',addList:(n:number)=>n?`添加 ${n} 张卡`:'添加学习卡',
  listFirst:(word:string,meaning:string)=>`第一张：${word} = ${meaning}`,listIncomplete:(n:number)=>`${n} 行缺少单词或意思，会跳过。`,
  listNone:'没有找到单词。每行需要一个单词和它的意思。',badList:'无法读取这个文件。请把它存成 UTF-8 编码的文本或 CSV 文件，不超过 5 MB。',
  listAdded:(n:number,kept:number)=>`已添加 ${n} 张学习卡${kept?`，跳过 ${kept} 个已有或过长的词`:''}`,listKnown:'这些词都已有学习卡，或者太长。'
}
const en:typeof zh={
  add:'Add word',pick:'Tap a word or type a phrase.',word:'Word or phrase',meaning:'Meaning',save:'Save card',edit:'Edit card',
  saved:'Added to Cards',duplicate:'You already saved this word.',offline:'Offline translation',smart:'Smart translation',
  suggesting:'Looking up…',manual:'Type the meaning in this sentence.',review:'Check the translation and adjust it if needed.',
  deck:'Language pair',sound:'Sound effects',dockBadge:'Show due cards on the Dock icon',help:'How to practise',level:n=>`Level ${n}`,paws:n=>`${n} paw ${n===1?'print':'prints'} collected`,
  first:'Collect your first word',intro:'Tap a sentence while reading, choose “Add word”, then pick a word to practise.',
  due:n=>`${n} ${n===1?'card':'cards'} ready`,next:t=>`Next review · ${t}`,ready:'All caught up!',
  start:n=>`Practise ${n} ${n===1?'card':'cards'}`,extra:'Free practice',free:'Free practice keeps your review dates and paw prints unchanged.',
  learned:(n,total)=>`${n} of ${total} known`,words:'My words',fresh:'New',learning:'Learning',known:'Known',now:'Now',
  prompt:'What does it mean?',reveal:'Show answer',grades:['Forgot','Hard','Good','Easy'],how:'How hard was it to recall?',
  minutes:n=>`${n} min`,days:n=>`${n} ${n===1?'day':'days'}`,finish:'Finish',nextCard:'Next card',done:'Round complete!',
  earned:n=>`+${n} paw ${n===1?'print':'prints'}`,levelUp:'Level up!',leave:'End round',progress:(n,total)=>`Card ${n} of ${total}`,
  cloze:'Cloze cards',clozePrompt:'Which word fills the gap?',
  remove:'Delete card',removed:'Card deleted',history:n=>`Reviewed ${n} ${n===1?'time':'times'}`,changed:'This card changed. Open it again.',loadError:'Could not load your cards. Try again.',
  instructions:[
    'Recall the meaning before you flip. Choose Forgot if you missed it. Otherwise rate how hard it was. Each button shows the wait until the next review.',
    'Earn a paw print for every scheduled card you practise, even if you forget. Five prints earn a level.',
    'Known words have been recalled after a day and are expected to stick for at least a week. Forgotten words come back sooner.',
    'Cards and progress stay on this device, even when you remove a book.',
    'With cloze cards on, the example sentence appears without its word. Recall the word itself, then reveal. A card whose sentence does not contain the word keeps its normal form.'
  ],
  backup:'Save backup',restore:'Restore backup',anki:'Export for Anki',
  restored:n=>`${n} ${n===1?'card':'cards'} restored`,upToDate:'All cards in this backup are already here.',badBackup:'This is not a SatzTatze card backup.',
  wordList:'Import word list',listLabel:pair=>`Words · ${pair}`,listExample:'Hund;dog\nKatze;cat',
  listHow:'Paste one word and its meaning per line, separated by a tab, semicolon or comma. An example sentence can follow. Lists from a spreadsheet or Anki work too.',
  chooseList:'Choose file',addList:n=>n?`Add ${n} ${n===1?'card':'cards'}`:'Add cards',
  listFirst:(word,meaning)=>`First card: ${word} = ${meaning}`,listIncomplete:n=>`${n} ${n===1?'line has':'lines have'} no word or meaning and will be skipped.`,
  listNone:'No words found. Each line needs a word and its meaning.',badList:'Could not read this file. Save it as UTF-8 text or CSV, up to 5 MB.',
  listAdded:(n,kept)=>`${n} ${n===1?'card':'cards'} added${kept?`. ${kept} skipped: already in Cards or too long`:''}`,listKnown:'These words are already in Cards or too long.'
}
export const cardText=()=>uiLocale()==='zh'?zh:en
