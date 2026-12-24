import {uiLocale} from './languages'

const zh={
  add:'添加单词',pick:'点选一个词，或输入短语。',word:'单词或短语',meaning:'意思',save:'保存学习卡',edit:'编辑学习卡',
  saved:'已保存到学习卡',duplicate:'这个词已有学习卡。',offline:'离线翻译',smart:'智能翻译',
  suggesting:'正在查找…',manual:'请填写这个词在句子中的意思。',review:'请检查译文，必要时修改。',
  deck:'语言组合',sound:'音效',help:'如何练习',level:(n:number)=>`第 ${n} 关`,paws:(n:number)=>`已收集 ${n} 个爪印`,
  first:'收集你的第一个词',intro:'阅读时点一下句子，选择“添加单词”，再点选想练习的词。',
  due:(n:number)=>`${n} 张卡等你练习`,next:(t:string)=>`下次复习时间为 ${t}`,ready:'都练完啦！',
  start:(n:number)=>`练习 ${n} 张卡`,extra:'自由练习',free:'自由练习不会改变复习时间，也不会增加爪印。',
  learned:(n:number,total:number)=>`${total} 个词，已掌握 ${n} 个`,words:'我的单词',fresh:'新词',learning:'学习中',known:'已掌握',now:'现在',
  prompt:'还记得它的意思吗？',reveal:'查看答案',grades:['忘了','较难','记得','很容易'],how:'回想起来有多难？',
  minutes:(n:number)=>`${n} 分钟`,days:(n:number)=>`${n} 天`,finish:'完成',nextCard:'下一个',done:'本轮完成！',
  earned:(n:number)=>`获得 ${n} 个爪印`,levelUp:'升级啦！',leave:'结束练习',progress:(n:number,total:number)=>`第 ${n} / ${total} 张`,
  remove:'删除学习卡',removed:'学习卡已删除',history:(n:number)=>`已练习 ${n} 次`,changed:'这张卡已更改，请重新打开。',loadError:'无法读取学习卡，请重试。',
  backup:'备份学习卡',backupIntro:'学习卡只保存在本机。导出成文件可以换设备或备份。',
  exportCsv:'导出 CSV',exportAnki:'导出 Anki 文件',importLabel:'粘贴 CSV 或 Anki 文本导入',importPlaceholder:'单词,意思,例句,书名',
  importNow:'导入',imported:(added:number,skipped:number)=>`已导入 ${added} 张卡${skipped?`，${skipped} 行未导入（重复或无效）`:''}`,
  importFailed:'导入失败，请检查文件。',exportFailed:'导出失败，请重试。',
  instructions:[
    '先回想词义再看答案。忘了就选“忘了”。想起来了，就根据难度选择其余三项。按钮下方是下次复习前的间隔。',
    '每练习一张到期卡就能获得一个爪印。集满五个就升级，答错也有奖励。',
    '隔天仍能想起、预计至少能记住一周的词会标为“已掌握”。忘记了就会更早复习。',
    '学习卡和进度只保存在本机，移除书籍后仍会保留。'
  ]
}
const en:typeof zh={
  add:'Add word',pick:'Tap a word or type a phrase.',word:'Word or phrase',meaning:'Meaning',save:'Save card',edit:'Edit card',
  saved:'Added to Cards',duplicate:'You already saved this word.',offline:'Offline translation',smart:'Smart translation',
  suggesting:'Looking up…',manual:'Type the meaning in this sentence.',review:'Check the translation and adjust it if needed.',
  deck:'Language pair',sound:'Sound effects',help:'How to practise',level:n=>`Level ${n}`,paws:n=>`${n} paw ${n===1?'print':'prints'} collected`,
  first:'Collect your first word',intro:'Tap a sentence while reading, choose “Add word”, then pick a word to practise.',
  due:n=>`${n} ${n===1?'card':'cards'} ready`,next:t=>`Next review · ${t}`,ready:'All caught up!',
  start:n=>`Practise ${n} ${n===1?'card':'cards'}`,extra:'Free practice',free:'Free practice keeps your review dates and paw prints unchanged.',
  learned:(n,total)=>`${n} of ${total} known`,words:'My words',fresh:'New',learning:'Learning',known:'Known',now:'Now',
  prompt:'What does it mean?',reveal:'Show answer',grades:['Forgot','Hard','Good','Easy'],how:'How hard was it to recall?',
  minutes:n=>`${n} min`,days:n=>`${n} ${n===1?'day':'days'}`,finish:'Finish',nextCard:'Next card',done:'Round complete!',
  earned:n=>`+${n} paw ${n===1?'print':'prints'}`,levelUp:'Level up!',leave:'End round',progress:(n,total)=>`Card ${n} of ${total}`,
  remove:'Delete card',removed:'Card deleted',history:n=>`Reviewed ${n} ${n===1?'time':'times'}`,changed:'This card changed. Open it again.',loadError:'Could not load your cards. Try again.',
  backup:'Back up cards',backupIntro:'Cards stay on this device. Export them to move to another device or keep a copy.',
  exportCsv:'Export CSV',exportAnki:'Export for Anki',importLabel:'Paste CSV or Anki text to import',importPlaceholder:'word,meaning,sentence,title',
  importNow:'Import',imported:(added,skipped)=>`Imported ${added} ${added===1?'card':'cards'}${skipped?`, ${skipped} rows skipped (duplicate or invalid)`:''}`,
  importFailed:'Import failed. Check the file.',exportFailed:'Export failed. Try again.',
  instructions:[
    'Recall the meaning before you flip. Choose Forgot if you missed it. Otherwise rate how hard it was. Each button shows the wait until the next review.',
    'Earn a paw print for every scheduled card you practise, even if you forget. Five prints earn a level.',
    'Known words have been recalled after a day and are expected to stick for at least a week. Forgotten words come back sooner.',
    'Cards and progress stay on this device, even when you remove a book.'
  ]
}
export const cardText=()=>uiLocale()==='zh'?zh:en
