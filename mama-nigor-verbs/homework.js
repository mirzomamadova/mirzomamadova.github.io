"use strict";

const PEOPLE = { nigor: "Нигор", mama: "Мама" };
const TEACHER_TELEGRAM = "sitoshik";
const PREFIX = "en-seven-verbs.v1.";
const el = id => document.getElementById(id);
const escapeText = str => String(str).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[ch]));
const memory = new Map();
let storageWorks = true;
function read(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? memory.get(key) : JSON.parse(raw);
  } catch { storageWorks = false; return memory.get(key); }
}
function save(key, value) {
  memory.set(key, value);
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); }
  catch { storageWorks = false; }
  if (!storageWorks) el("storageNote").textContent = "Прогресс доступен до закрытия страницы. Результат можно скопировать или скачать.";
}
let pupil = read("pupil") === "mama" ? "mama" : "nigor";
let heard = "", audioSequence = 0, currentView = "";
const quickAnswers = new Map();
const demoChoices = new Map();
const voice = el("voice");
const generalModel = {subject:"You", be:"are", rest:"ready", ru:"Ты готова.", questionRu:"Ты готова?"};
const needsAudio = stage => ["listen","dictation"].includes(stage);
const typedStage = stage => ["recall","dictation"].includes(stage);
const dayKey = n => pupil + ".day" + n;
const dateLabel = iso => iso ? new Date(iso).toLocaleDateString("ru-RU") : "";
const link = (url,label,secondary=false) => `<a class="button${secondary?" secondary":""}" href="#${url}">${label}</a>`;

function shuffled(items) {
  const result = [...items];
  for (let i=result.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}
function optionsFor(word) {
  const pair = word === "live" ? "like" : word === "like" ? "live" : "";
  const others = shuffled(ALL_WORDS.filter(x => x !== word && x !== pair));
  return shuffled([word, ...(pair ? [pair, others[0]] : others.slice(0,2))]);
}
function stagesFor(n,run) {
  return run.selection ? DAYS[n].steps.filter(stage => run.selection[stage]?.length) : DAYS[n].steps;
}
function makeRound(s,n) {
  const stage = stagesFor(n,s)[s.phase];
  const words = s.selection?.[stage] || ALL_WORDS;
  s.queue = stage === "study" ? [...words] : shuffled(words);
  s.turn = 0;
  s.feedback = null;
  s.typed = "";
  s.options = optionsFor(s.queue[0]);
}
function blankDay(n,kind,selection) {
  const s = {phase:0, queue:[], first:{}, missed:[], done:false, turn:0, attempts:0, feedback:null, typed:"", finished:""};
  if (kind) {
    s.kind=kind;
    s.id=globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+Math.random().toString(36).slice(2);
    if (selection) s.selection=selection;
  }
  makeRound(s,n);
  return s;
}
function stateFor(n) { return read(dayKey(n)); }
function runFor(n) {
  const day=stateFor(n);
  return day?.draft || day;
}
function saveRun(n,run) {
  const day=stateFor(n);
  if (!run.kind) {
    if (!day?.done) save(dayKey(n),run);
    return;
  }
  if (day?.draft?.id!==run.id) return;
  if (run.done) {
    (day.repeats ||= []).push({kind:run.kind, first:run.first, wrong:run.wrong, finished:run.finished});
    delete day.draft;
  } else day.draft=run;
  save(dayKey(n),day);
}
function ensureDay(n) {
  let s = stateFor(n);
  if (!s) { s=blankDay(n); save(dayKey(n),s); }
  if (read(pupil+".lastDay")!==n) save(pupil+".lastDay",n);
  return s;
}
function currentRoute() {
  const raw=location.hash.slice(1);
  return /^(plan|words|report|theory(?:-(positive|negative|yesno|wh))?|day-[12])$/.test(raw) ? raw : "plan";
}
const dayFromRoute = () => Number((/^day-([12])$/.exec(currentRoute())||[])[1]) || 0;
const taskId = (n,s) => [pupil,n,s.id||"first",s.phase,s.turn].join(".");
const practiced = s => !!s && (s.attempts>0 || s.turn>0 || s.phase>0 || s.done);
function stopAudio() {
  audioSequence++;
  voice.pause();
  document.querySelectorAll(".is-playing").forEach(e => e.classList.remove("is-playing"));
  el("audioStatus").textContent="";
}
function drawIntro(title,sub,showCount=false) {
  const done=[1,2].filter(n=>stateFor(n)?.done).length;
  el("intro").innerHTML=`<section class="intro"><div><h1>${title}</h1><p>${sub}</p></div>${showCount?`<div class="completion-count"><strong>${done} / 2</strong><span>дней пройдено</span></div>`:""}</section>`;
}
function audioButtons(target="task",concise=false) {
  const name = target === "task" ? "" : " "+target;
  return `<span class="audio-controls"><button type="button" class="audio-button" data-audio="${target}" aria-label="Послушать${name}">▶ Послушать</button><button type="button" class="audio-button slow${concise?" extra-slow":""}" data-audio="${target}" data-slow aria-label="Послушать медленно${name}">Медленнее</button></span>`;
}
function renderPlan() {
  drawIntro("Выучи семь глаголов","Выбери своё имя вверху. Сегодня послушай и прочитай слова, а завтра попробуй написать их по памяти.",true);
  const cards=[1,2].map(n=>{
    const d=DAYS[n], s=stateFor(n);
    const label=s?.draft?"Продолжить повторение":s?.done?"Посмотреть результат":practiced(s)?"Продолжить день "+n:"Начать день "+n;
    return `<article class="day-card"><div class="day-date"><h2>День ${n}</h2><span>${d.minutes}</span></div><h3>${d.title}</h3><p class="day-description">${d.goal}</p><ol class="timed-steps">${d.plan.map(([time,title])=>`<li><b>${time}</b><span>${title}</span></li>`).join("")}</ol>${link("day-"+n,label+" →",n===2&&!practiced(s))}${s?.done?' <span class="done-mark">Пройдено ✓</span>':""}</article>`;
  }).join("");
  return `<div class="day-cards">${cards}</div><div class="plan-bottom"><section><h2>Слова урока</h2><div class="word-strip" lang="en">${ALL_WORDS.map(w=>`<span>${w}</span>`).join("")}</div><div class="plain-links"><a href="#words">Открыть словарь с озвучкой →</a></div></section><section><h2>Повторить to be</h2><p>По желанию можно разобрать, как сказать «Я дома», «Я не дома» и как задать вопрос.</p><div class="plain-links"><a href="#theory">Открыть библиотеку →</a></div></section></div>`;
}
function returnLink() {
  const last=read(pupil+".lastDay");
  return last && !runFor(last)?.done ? link("day-"+last,"Вернуться к заданию",true) : link("plan","К плану занятий",true);
}
function renderWords() {
  drawIntro("Словарь глаголов","Прочитай слово, послушай произношение и повтори вслух.");
  return `<section class="soundlist"><div class="word-index">${WORDS.map(w=>`<div><strong lang="en">${w.en}</strong><span class="ipa">${w.ipa}</span><span class="wmean">${w.ru}</span>${audioButtons(w.en,true)}</div>`).join("")}</div><p class="contrast-note"><b lang="en">live</b> /lɪv/ — «жить», короткий звук, примерно «лив». В слове <b lang="en">like</b> /laɪk/ слышно «ай».</p><div class="hw-actions">${returnLink()}</div></section>`;
}
function scores(n,s) {
  return DAYS[n].steps.filter(stage=>stage!=="study").map(stage=>{
    const answers=Object.values(s?.first[stage]||{});
    return {label:STAGES[stage].title,total:answers.length,correct:answers.filter(Boolean).length};
  });
}
function mistakesFor(n,day,fromFirst=false) {
  let source=day;
  let reviews=[];
  for (const attempt of day.repeats || []) {
    if (!fromFirst && attempt.kind==="full") { source=attempt; reviews=[]; }
    else reviews.push(attempt);
  }
  const items=[];
  for (const stage of DAYS[n].steps) {
    for (const word of ALL_WORDS) {
      if (source.first[stage]?.[word]!==false) continue;
      let fixed=false;
      for (const attempt of reviews) {
        const result=attempt.first[stage]?.[word];
        if (result!==undefined) fixed=result;
      }
      items.push({stage,word,fixed,given:source.wrong?.[stage]?.[word]});
    }
  }
  return items;
}
function totalScore(run) {
  const marks=Object.values(run.first).flatMap(answers=>Object.values(answers));
  return marks.filter(Boolean).length+" из "+marks.length;
}
function attemptTitle(attempt) {
  return attempt.kind==="errors" ? "Только ошибки" : attempt.kind==="full" ? "Весь день заново" : "Первая попытка";
}
function retryButtons(n,day) {
  if (day.draft) return link("day-"+n,"Продолжить повторение",true);
  const errors=mistakesFor(n,day);
  const pending=errors.filter(item=>!item.fixed).length;
  return `<div class="retry-actions">${errors.length?`<button type="button" class="button secondary" data-repeat="errors" data-day="${n}">${pending?"Пройти только ошибки ("+pending+")":"Повторить прежние ошибки"}</button>`:""}<button type="button" class="button secondary" data-repeat="full" data-day="${n}">Пройти день заново</button></div>`;
}
function startRepeat(n,kind) {
  const day=stateFor(n);
  if (!day?.done || !["errors","full"].includes(kind)) return;
  if (!day.draft) {
    let selection;
    if (kind==="errors") {
      const issues=mistakesFor(n,day);
      if (!issues.length) return;
      const pending=issues.filter(item=>!item.fixed);
      selection={};
      for (const {stage,word} of pending.length?pending:issues) (selection[stage] ||= []).push(word);
    }
    day.draft=blankDay(n,kind,selection);
    save(dayKey(n),day);
  }
  if (currentRoute()!=="day-"+n) { location.hash="day-"+n; return; }
  stopAudio(); heard=""; render();
  document.querySelector(".hw-task h2")?.focus();
}
function summaryCard(n,s,withActions=false) {
  const status=s?.done?"Пройдено · "+dateLabel(s.finished):practiced(s)?"В процессе":"Ещё не начат";
  const repeats=s?.repeats || [];
  const last=repeats.at(-1);
  const firstIssues=s?.done?mistakesFor(n,s,true):[];
  const fixed=firstIssues.filter(item=>item.fixed).length;
  return `<article><h3>День ${n} · ${DAYS[n].title}</h3><p class="mini-note">${status}</p>
    ${last?"<p><b>Первое прохождение</b></p>":""}${scores(n,s).map(x=>`<p>${x.label} — ${x.total?`${x.correct} из ${x.total} с первой попытки`:"пока нет ответов"}</p>`).join("")}
    ${last?`<p><b>Последнее повторение</b> · ${attemptTitle(last)} · ${totalScore(last)} с первой попытки.</p>`:""}
    ${firstIssues.length?`<p>Исправлено ошибок первого прохождения: ${fixed} из ${firstIssues.length}.</p>`:s?.done?"<p>При первом прохождении все ответы были верны.</p>":""}
    ${withActions?(s?.done?retryButtons(n,s):link("day-"+n,practiced(s)?"Продолжить день "+n:"Начать день "+n,true)):""}</article>`;
}
function reviewDetails(n,day) {
  const issues=mistakesFor(n,day);
  if (!issues.length) return "";
  return `<details class="review-details"><summary>Разобрать ошибки · ${issues.length}</summary>${issues.map(({stage,word,fixed,given})=>{
    const answer=stage==="read"?WORD_BY_ID[word].ru:word;
    return `<div class="review-item"><b>${word} — ${WORD_BY_ID[word].ru}</b><p class="mini-note">${STAGES[stage].title}${fixed?" · Исправлено ✓":""}</p>${given!==undefined?`<p>${given?"Твой ответ — "+escapeText(given)+".":"Была открыта подсказка."}</p>`:""}<p>Правильный ответ — <b>${answer}</b>.</p>${audioButtons(word,true)}</div>`;
  }).join("")}</details>`;
}
function historyDetails(day) {
  const runs=[day,...(day.repeats||[])];
  if (runs.length<2) return "";
  return `<details class="review-details"><summary>История попыток · ${runs.length}</summary><ol>${runs.map(run=>`<li>${attemptTitle(run)} · ${totalScore(run)} с первой попытки · ${dateLabel(run.finished)}</li>`).join("")}</ol></details>`;
}
function dayResult(n,day) {
  const last=day.repeats?.at(-1);
  const title=last?.kind==="errors"?"Работа над ошибками завершена":last?"День "+n+" пройден ещё раз":"День "+n+" пройден ✓";
  return `<section class="hw-task hw-report"><h2 id="dayResultHeading" tabindex="-1">${title}</h2>${delivery(n)}${retryButtons(n,day)}<div class="scorebox day-score">${summaryCard(n,day)}</div>${reviewDetails(n,day)}${historyDetails(day)}<div class="hw-actions">${n===1&&!stateFor(2)?.done?link("day-2","Перейти ко второму дню",true):link("plan","К плану",true)}<a class="text-button" href="#report">Общий отчёт за два дня</a><a class="text-button" href="#words">Повторить слова в словаре</a></div></section>`;
}
function renderDay(n) {
  const day=ensureDay(n), d=DAYS[n], s=day.draft||day;
  const subtitle=s.kind==="errors"?"Повтори слова в тех заданиях, где была ошибка.":s.kind==="full"?"Повторное прохождение всех заданий дня.":d.goal;
  drawIntro("День "+n+" · "+d.title,subtitle,true);
  if (s.done) return dayResult(n,day);
  const steps=stagesFor(n,s), stage=steps[s.phase], w=WORD_BY_ID[s.queue[0]], data=STAGES[stage];
  const gate=needsAudio(stage)&&heard!==taskId(n,s);
  const roundSize=s.selection?.[stage]?.length || ALL_WORDS.length;
  const completed=roundSize-s.queue.length;
  const reveal=!!s.feedback;
  let body="";
  if(stage==="study"){
    body=`<div class="memory-model"><p lang="en" class="word-title">${w.en}</p><p class="ipa">${w.ipa}</p><p class="ruword">${w.ru}</p>${audioButtons()}<p class="hintline">${w.hint}</p></div><div class="hw-actions"><button class="button" data-next>${s.queue.length===1?"Перейти к заданию на слух →":"Следующее слово →"}</button></div>`;
  }else{
    if(needsAudio(stage)) body=`<div class="listen-panel"><b>Послушай слово</b>${audioButtons()}</div>`;
    else body=`<div class="study-face"><p class="task-prompt" ${stage==="read"?'lang="en"':""}>${stage==="read"?w.en:w.ru}</p></div>`;
    if(!reveal){
      if(typedStage(stage)){
        body+=`<form class="hw-input" id="answerForm"><label for="wordEntry">Слово по-английски</label><input id="wordEntry" dir="ltr" lang="en" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="36" value="${escapeText(s.typed)}" required><button class="button" type="submit" data-gated ${gate?"disabled":""}>Проверить</button></form>`;
      }else{
        body+=`<div class="hw-options">${s.options.map((id,i)=>`<button type="button" data-choice="${i}" data-gated ${gate?"disabled":""} ${stage==="listen"?'lang="en"':""}>${stage==="read"?WORD_BY_ID[id].ru:id}</button>`).join("")}</div>`;
      }
      body+=`<button type="button" class="text-button" data-forgot>Не помню · показать ответ</button>`;
    }else{
      body+=`<div class="hw-feedback${s.feedback.ok?"":" retry"}" role="status"><b>${s.feedback.ok?"Верно!":"Повторим это слово ещё раз."}</b><p><strong lang="en">${w.en}</strong> ${w.ipa} — ${w.ru}.</p>${s.feedback.given&&!s.feedback.ok?`<p>Твой ответ — ${escapeText(s.feedback.given)}.</p>`:""}${s.feedback.ok?"":audioButtons()}</div><div class="hw-actions"><button type="button" class="button" data-next>${s.feedback.ok&&s.queue.length===1&&s.phase===steps.length-1?"Посмотреть результат":"Дальше →"}</button></div>`;
    }
  }
  return `<section class="hw-task exercise-content"><div class="study-stage"><strong>${s.kind==="errors"?"Только ошибки · ":""}Шаг ${s.phase+1} из ${steps.length}</strong><span>${stage==="study"?"Карточка "+(completed+1)+" из "+roundSize:"Пройдено слов: "+completed+" из "+roundSize}</span></div><h2 tabindex="-1">${data.title}</h2><p class="lead">${data.instruction}</p>${body}<a class="text-button" href="#plan">← К плану</a></section>`;
}
function evaluateTask(given,isCorrect) {
  const n=dayFromRoute(); if (!n) return;
  const s=runFor(n); if (!s||s.done||s.feedback) return;
  const stage=stagesFor(n,s)[s.phase], id=s.queue[0]; 
  if(stage==="study") return;
  const first=s.first[stage] ||= {};
  if(!Object.hasOwn(first,id)) {
    first[id]=isCorrect;
    if(!isCorrect) { s.wrong ||= {}; (s.wrong[stage] ||= {})[id]=given; }
  }
  if(!isCorrect&&!s.missed.includes(id)) s.missed.push(id);
  s.attempts++;
  s.feedback={ok:isCorrect,given};
  saveRun(n,s); stopAudio(); render();
  document.querySelector("[data-next]")?.focus({preventScroll:true});
}
function advance() {
  const n=dayFromRoute(); if(!n) return;
  const s=runFor(n); if(!s||s.done) return;
  const steps=stagesFor(n,s), stage=steps[s.phase];
  if(stage!=="study"&&!s.feedback) return;
  const id=s.queue.shift();
  if(stage!=="study"&&!s.feedback.ok) s.queue.push(id);
  s.turn++; s.feedback=null; s.typed="";
  if(!s.queue.length){
    s.phase++;
    if(s.phase===steps.length){s.done=true;s.finished=new Date().toISOString();}
    else makeRound(s,n);
  }else s.options=optionsFor(s.queue[0]);
  saveRun(n,s); heard=""; stopAudio(); render();
  if(!s.done){
    const selector=needsAudio(steps[s.phase])?"[data-audio]":typedStage(steps[s.phase])?"#wordEntry":steps[s.phase]==="study"?"[data-audio]":"[data-choice]";
    document.querySelector(selector)?.focus({preventScroll:true});
  } else el("dayResultHeading")?.focus();
}
function normal(s){return s.trim().toLowerCase();}
function table(headers,rows){
  return `<table class="theory-table"><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(cell=>`<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
function chips(tokens){
  return tokens.map(([token,be])=>`<span lang="en" class="pill-block${be?" be":""}">${token}</span>`).join(" ");
}
function grammarDetails(topic) {
  if(topic.id==="positive"){
    const rows=[["I","am","I’m"],["he / she / it","is","he’s / she’s / it’s"],["you / we / they","are","you’re / we’re / they’re"]];
    return `<h3>Как выбрать форму</h3>${table(["Кто","Форма","Коротко"],rows)}<p class="mini-note">Одно имя заменяет he или she. Например, Nigor is here. Если людей двое, выбираем are.</p>`;
  }
  if(topic.id==="negative"){
    return `<h3>Полная и короткая формы</h3>${table(["Полностью","Коротко"],[["I am not","I’m not"],["she is not","she isn’t / she’s not"],["they are not","they aren’t / they’re not"]])}<p class="mini-note">Так же с he и it ставим isn’t, с you и we — aren’t.</p>`;
  }
  if(topic.id==="yesno"){
    return `<h3>Переставь два слова</h3><div id="moveDemo">${window.QuestionTheory.question(generalModel)}</div>`;
  }
  return `<h3>Где телефон?</h3>${chips([["Where"],["is",true],["my phone?"]])}<div class="ex-row"><strong lang="en">Here! · It’s here.</strong><small>Телефон рядом с тобой. Покажи на него и скажи «Вот он!»</small></div><div class="ex-row"><strong lang="en">There! · It’s there.</strong><small>Телефон на столе в другом конце комнаты. Укажи туда и скажи «Вон там!»</small></div>`;
}
function extraDemo(topic) {
  if(!["positive","negative"].includes(topic.id))return "";
  const subjects=[["I","am","Я"],["She","is","Она"],["They","are","Они"]];
  const chosen=demoChoices.get(pupil+topic.id)??0;
  const [who,be,ru]=subjects[chosen];
  return `<h3>Поменяй того, о ком говоришь</h3><div class="quick-answers">${subjects.map(([sub],i)=>`<button type="button" data-demo="${i}" aria-pressed="${chosen===i}">${sub}</button>`).join("")}</div><div aria-live="polite">${chips([[who],[be,true],...(topic.id==="negative"?[["not",true]]:[]),["at home."]])}<p>${ru} ${topic.id==="negative"?"не ":""}дома.</p></div>`;
}
function fillQuick(topic) {
  const key=pupil+"."+topic.id;
  const selections=quickAnswers.get(key)||{};
  return topic.checks.map(([q,opts,answer,why],i)=>{
    const selected=selections[i]; const hit=selected!==undefined&&opts[selected]===answer;
    return `<div class="quick-row"><p><b>${q}</b></p><div class="quick-answers">${opts.map((item,j)=>`<button type="button" data-quick="${i}" data-ans="${j}" aria-pressed="${selected===j}">${item}</button>`).join("")}</div>${selected===undefined?"":`<div class="hw-feedback${hit?"":" retry"}" role="status">${hit?"Верно. ":"Попробуй ещё раз. "}${why}</div>`}</div>`;
  }).join("");
}
function renderTheory(route){
  const topic=TOPICS.find(t=>t.id===route.slice(7))||TOPICS[0];
  drawIntro("Библиотека to be","Открой тему, которую хочется повторить. В каждой есть правило, примеры с переводом и две короткие проверки.");
  const examples=topic.models.map(([en,ru])=>`<div class="ex-row"><strong lang="en">${en}</strong><small>${ru}</small></div>`).join("");
  const checksKey=pupil+"."+topic.id;
  return `<section class="library"><div class="topic-index" role="group" aria-label="Темы по to be">${TOPICS.map(t=>`<button type="button" data-topic="${t.id}" aria-pressed="${topic.id===t.id}">${t.title}</button>`).join("")}</div><h2>${topic.title}</h2><p class="lead">${topic.lead}</p><div class="formula-card">${topic.formula}</div><div class="topic-spread"><div class="theory-box">${grammarDetails(topic)}${extraDemo(topic)}</div><div class="theory-box"><h3>Примеры с переводом</h3>${examples}${topic.id==="wh"?'<p class="mini-note">В вопросе <b lang="en">Who is at home?</b> («Кто дома?») слово <b lang="en">who</b> само обозначает того, о ком спрашивают.</p>':""}</div></div><details class="quick" ${quickAnswers.has(checksKey)?"open":""}><summary>Проверить себя · 2 вопроса</summary><div id="quickRows">${fillQuick(topic)}</div></details><div class="hw-actions">${returnLink()}</div></section>`;
}
function reportText(dayNumber=0){
  const lines=[PEOPLE[pupil]+" · Семь глаголов"];
  if (!dayNumber) lines.push("Пройдено дней: "+[1,2].filter(n=>stateFor(n)?.done).length+" из 2.");
  for(const n of dayNumber?[dayNumber]:[1,2]){
    const s=stateFor(n);
    lines.push("","День "+n+" · "+DAYS[n].title+" — "+(s?.done?"пройден "+dateLabel(s.finished):practiced(s)?"в процессе":"ещё не начат"));
    for(const x of scores(n,s)) if(x.total) lines.push(x.label+": "+x.correct+" из "+x.total+" с первой попытки.");
    if(s?.missed.length) lines.push("При первом прохождении были ошибки: "+s.missed.join(", ")+".");
    if(!s?.done) continue;
    const repeats=s.repeats || [], last=repeats.at(-1);
    if(last){
      lines.push("Завершено повторений: "+repeats.length+".");
      const full=[...repeats].reverse().find(r=>r.kind==="full");
      if(full) lines.push("Последнее полное прохождение: "+totalScore(full)+" с первой попытки.");
      if(last.kind==="errors") lines.push("Последняя работа над ошибками: "+totalScore(last)+" с первой попытки.");
      const firstIssues=mistakesFor(n,s,true);
      if(firstIssues.length) lines.push("Исправлено ошибок первого прохождения: "+firstIssues.filter(item=>item.fixed).length+" из "+firstIssues.length+".");
      const remaining=[...new Set(mistakesFor(n,s).filter(item=>!item.fixed).map(item=>item.word))];
      if(remaining.length) lines.push("Ещё повторить: "+remaining.join(", ")+".");
    }
  }
  return lines.join("\n");
}
function delivery(n=0) {
  const text=reportText(n);
  const toTeacher="https://t.me/"+TEACHER_TELEGRAM+"?text="+encodeURIComponent(text);
  return `<div class="report-delivery">
    <p class="delivery-caption">${n?"Отчёт за день "+n:"Общий отчёт за два дня"}</p>
    <div class="delivery-actions"><a class="button" data-telegram href="${escapeText(toTeacher)}" target="_blank" rel="noopener noreferrer">Отправить отчёт в Telegram</a><button type="button" class="text-button" data-copy>Скопировать текст</button></div>
    <p class="delivery-help">Откроется чат с преподавателем <b>@${TEACHER_TELEGRAM}</b>. Нажми в чате «Отправить».</p>
    <details class="delivery-preview"><summary>Посмотреть текст отчёта</summary><textarea class="reporttext" id="reportText" aria-label="Текст отчёта" readonly>${escapeText(text)}</textarea><div class="delivery-actions"><button type="button" class="text-button" data-download>Скачать отчёт</button>${typeof navigator.share==="function"?'<button type="button" class="text-button" data-share>Поделиться другим способом</button>':""}</div></details>
    <p class="report-note" role="status" id="reportNote"></p></div>`;
}
function renderReport(){
  drawIntro("Отчёт · "+PEOPLE[pupil],"Здесь можно отправить результаты преподавателю или выбрать день для повторения.");
  return `<section class="hw-report">${delivery()}<div class="scorebox">${[1,2].map(n=>summaryCard(n,stateFor(n),true)).join("")}</div></section>`;
}
function render(){
  const route=currentRoute();
  currentView=route;
  const tab=route.startsWith("day-")?"plan":route.startsWith("theory")?"theory":route;
  document.querySelectorAll("[data-tab]").forEach(x=>x.dataset.tab===tab?x.setAttribute("aria-current","page"):x.removeAttribute("aria-current"));
  document.querySelectorAll("[data-pupil]").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.pupil===pupil)));
  let view;
  if(route.startsWith("day-")) view=renderDay(dayFromRoute());
  else if(tab==="words") view=renderWords();
  else if(tab==="theory") view=renderTheory(route);
  else if(tab==="report") view=renderReport();
  else view=renderPlan();
  el("content").innerHTML=view;
  if(!storageWorks) el("storageNote").textContent="Прогресс доступен до закрытия страницы. Результат можно скопировать или скачать.";
}
async function playRecording(button) {
  const n=dayFromRoute();
  const s=n?runFor(n):null;
  const target=button.dataset.audio==="task"?s?.queue[0]:button.dataset.audio;
  if(!WORD_RECORDINGS[target]) return;
  stopAudio();
  const sequence=audioSequence, token=n&&s?taskId(n,s):"";
  voice.src=WORD_RECORDINGS[target];
  voice.playbackRate=button.hasAttribute("data-slow") ? 0.76 : 1;
  voice.preservesPitch=true;
  try {
    await voice.play();
    if(sequence!==audioSequence) return;
    button.classList.add("is-playing");
    if(button.dataset.audio==="task" && token){
      heard=token;
      document.querySelectorAll("[data-gated]").forEach(x=>x.disabled=false);
    }
  } catch {
    if(sequence===audioSequence) el("audioStatus").textContent="Запись не запустилась. Нажми «Послушать» ещё раз.";
  }
}
voice.addEventListener("ended",()=>document.querySelectorAll(".is-playing").forEach(x=>x.classList.remove("is-playing")));
function copyFallback(message) {
  const box=el("reportText");box.closest("details").open=true;box.focus();box.select();box.setSelectionRange(0,box.value.length);
  try{if(document.execCommand("copy")){el("reportNote").textContent="Отчёт скопирован. Можно вставить его в чат @sitoshik.";return;}}catch{}
  el("reportNote").textContent=message||"Текст выделен. Выбери «Копировать» в меню или скачай отчёт.";
}
async function reportAction(action){
  const text=el("reportText").value;
  if(action==="download"){
    const url=URL.createObjectURL(new Blob(["\uFEFF",text],{type:"text/plain;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="English-"+pupil+"-verbs.txt";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000); el("reportNote").textContent="Отчёт сохранён в текстовый файл.";return;
  }
  if(action==="share"){
    try{await navigator.share({title:"Семь глаголов · "+PEOPLE[pupil],text});}catch(err){if(err.name!=="AbortError"&&el("reportNote"))copyFallback();}
    return;
  }
  try{await navigator.clipboard.writeText(text);if(el("reportNote"))el("reportNote").textContent="Отчёт скопирован. Можно вставить его в чат @sitoshik.";}
  catch{if(el("reportNote"))copyFallback();}
}
document.addEventListener("click",event=>{
  const b=event.target.closest("button"); if(!b||b.disabled)return;
  const ds=b.dataset;
  if(ds.pupil){
    if(ds.pupil===pupil)return;
    stopAudio();heard="";pupil=ds.pupil;save("pupil",pupil);render();return;
  }
  if(ds.repeat){startRepeat(Number(ds.day),ds.repeat);return;}
  if("audio" in ds){void playRecording(b);return;}
  if("next" in ds){advance();return;}
  if("forgot" in ds){evaluateTask("",false);return;}
  if("choice" in ds){
    const n=dayFromRoute(),s=runFor(n),option=s.options[Number(ds.choice)],stage=stagesFor(n,s)[s.phase];
    evaluateTask(stage==="read"?WORD_BY_ID[option].ru:option,option===s.queue[0]);return;
  }
  if(ds.topic){location.hash="theory-"+ds.topic;return;}
  if(ds.theory==="move"){window.QuestionTheory.move(el("moveDemo"),generalModel);return;}
  const topic=TOPICS.find(t=>t.id===currentRoute().slice(7))||TOPICS[0];
  if("demo" in ds){
    demoChoices.set(pupil+topic.id,Number(ds.demo));
    b.parentElement.parentElement.innerHTML=grammarDetails(topic)+extraDemo(topic);
    document.querySelector('[data-demo="'+ds.demo+'"]')?.focus({preventScroll:true});return;
  }
  if("quick" in ds){
    const key=pupil+"."+topic.id, selected=quickAnswers.get(key)||{};
    selected[ds.quick]=Number(ds.ans);quickAnswers.set(key,selected);
    el("quickRows").innerHTML=fillQuick(topic);
    el("quickRows").querySelector('[data-quick="'+ds.quick+'"][data-ans="'+ds.ans+'"]')?.focus({preventScroll:true});return;
  }
  for(const action of ["copy","download","share"]) if(action in ds){void reportAction(action);return;}
});
document.addEventListener("input",event=>{
  if(event.target.id!=="wordEntry")return;
  const n=dayFromRoute(),s=runFor(n); if(!s||s.done||s.feedback)return;
  s.typed=event.target.value;saveRun(n,s);
});
document.addEventListener("submit",event=>{
  if(event.target.id!=="answerForm")return;
  event.preventDefault();
  const n=dayFromRoute(),s=runFor(n),stage=stagesFor(n,s)[s.phase];
  if(needsAudio(stage)&&heard!==taskId(n,s))return;
  const value=el("wordEntry").value.trim();if(!value)return;
  evaluateTask(value,normal(value)===s.queue[0]);
});
window.addEventListener("hashchange",()=>{
  if(currentRoute()!==currentView){stopAudio();heard="";render();
    if(currentRoute().startsWith("theory-")) document.querySelector('[data-topic][aria-pressed="true"]')?.focus({preventScroll:true});
    else {window.scrollTo(0,0);el("main").focus({preventScroll:true});}
  }
});
window.addEventListener("storage",event=>{
  if(event.key?.startsWith(PREFIX+pupil+".day")){stopAudio();heard="";render();}
});
render();
