'use strict';

const byId = (id) => document.getElementById(id);
const ui = Object.fromEntries([
  'home', 'log', 'album', 'album-count', 'stage', 'scene-art', 'title-panel', 'start', 'resume',
  'play-panel', 'chapter', 'speaker', 'line', 'choices', 'next', 'ending-panel', 'ending-type',
  'ending-title', 'ending-copy', 'ending-album', 'ending-home', 'game-hint', 'save-note',
  'panel-dialog', 'panel-title', 'panel-body',
].map((id) => [id, byId(id)]));

const saveKey = 'one-umbrella:story:1';
const albumKey = 'one-umbrella:endings:1';
let storageWorks = true;
let screen = 'title';
let current = readGame();
const seen = new Set(readAlbum());

function read(key) {
  let value;
  try {
    value = localStorage.getItem(key);
  } catch {
    storageWorks = false;
    return null;
  }
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    storageWorks = false;
  }
}

function readGame() {
  const snapshot = read(saveKey);
  if (!snapshot || typeof snapshot !== 'object') return null;

  const passage = snapshot.ending
    ? Object.hasOwn(novel.endings, snapshot.ending) && novel.endings[snapshot.ending]
    : Object.hasOwn(novel.scenes, snapshot.scene) && novel.scenes[snapshot.scene];
  if (!passage || snapshot.finished || !Number.isInteger(snapshot.line) || snapshot.line < 0
    || snapshot.line >= passage.lines.length || !Number.isInteger(snapshot.warmth)) return null;

  snapshot.ending ||= null;
  snapshot.warmth = Math.min(2, Math.max(0, snapshot.warmth));
  snapshot.history = Array.isArray(snapshot.history)
    ? snapshot.history.filter((entry) => Array.isArray(entry) && entry.length === 2
      && entry.every((value) => typeof value === 'string')).slice(-60)
    : [];
  return snapshot;
}

function readAlbum() {
  const list = read(albumKey);
  return Array.isArray(list) ? list.filter((id) => typeof id === 'string' && Object.hasOwn(novel.endings, id)) : [];
}

function passage() {
  return current.ending ? novel.endings[current.ending] : novel.scenes[current.scene];
}

function remember(entry) {
  if (entry) current.history.push(entry);
}

function displayArt(key) {
  if (ui.stage.dataset.art === key) return;
  ui.stage.dataset.art = key;
  ui['scene-art'].src = novel.art[key];
}

function revealScreen(name) {
  screen = name;
  ui.stage.dataset.screen = name;
  ui['title-panel'].hidden = name !== 'title';
  ui['play-panel'].hidden = name !== 'play';
  ui['ending-panel'].hidden = name !== 'end';
  ui.log.hidden = name === 'title';
  ui['game-hint'].textContent = name === 'play'
    ? '대사창을 클릭하거나 Enter로 진행하세요.'
    : '엔딩 3개를 모을 수 있어요.';
}

function updateSaveNote() {
  ui['album-count'].textContent = seen.size + '/' + Object.keys(novel.endings).length;
  ui['save-note'].textContent = storageWorks
    ? '진행은 이 브라우저에 저장됩니다.'
    : '지금 열린 탭에서 이어서 읽을 수 있어요.';
}

function showTitle(focus = true) {
  displayArt('cafe');
  revealScreen('title');
  ui.resume.hidden = !current || current.finished;
  ui.start.firstChild.textContent = ui.resume.hidden ? '이야기 시작 ' : '처음부터 ';
  updateSaveNote();
  if (focus) (ui.resume.hidden ? ui.start : ui.resume).focus({ preventScroll: true });
}

function start() {
  current = { scene: 'arrival', line: 0, warmth: 0, ending: null, finished: false, history: [] };
  remember(passage().lines[0]);
  renderPassage(true);
}

function renderPassage(focus = false) {
  const node = passage();
  revealScreen('play');
  displayArt(node.art);
  ui.chapter.textContent = current.ending ? '빗속의 약속' : node.chapter;
  const [speaker, words] = node.lines[current.line];
  ui.speaker.textContent = speaker;
  ui.line.textContent = words;

  const options = current.line === node.lines.length - 1 ? node.choices : undefined;
  ui.choices.replaceChildren();
  ui.choices.hidden = !options;
  ui.next.hidden = Boolean(options);
  if (options) {
    for (const option of options) {
      const button = document.createElement('button');
      button.className = 'choice';
      button.type = 'button';
      button.textContent = option.label;
      button.addEventListener('click', () => choose(option));
      ui.choices.append(button);
    }
  }
  write(saveKey, current);
  updateSaveNote();
  if (focus || (options && document.activeElement === document.body)) {
    (options ? ui.choices.firstElementChild : ui.next).focus({ preventScroll: true });
  }
}

function choose(option) {
  remember(['나', option.label]);
  current.line = 0;
  if (option.finish) {
    current.ending = option.finish === 'share' ? (current.warmth >= 2 ? 'together' : 'later') : option.finish;
  } else {
    current.warmth += option.warmth;
    current.scene = option.next;
  }
  remember(passage().lines[0]);
  renderPassage(true);
}

function advance() {
  if (screen !== 'play' || !ui.choices.hidden || ui['panel-dialog'].open) return;
  const node = passage();
  if (current.line + 1 < node.lines.length) {
    current.line++;
  } else if (current.ending) {
    showEnding();
    return;
  } else {
    current.scene = node.next;
    current.line = 0;
  }
  remember(passage().lines[current.line]);
  renderPassage(true);
}

function showEnding() {
  const ending = novel.endings[current.ending];
  current.finished = true;
  seen.add(current.ending);
  write(saveKey, current);
  write(albumKey, [...seen]);
  displayArt(ending.art);
  revealScreen('end');
  ui['ending-type'].textContent = ending.type;
  ui['ending-title'].textContent = ending.title;
  ui['ending-copy'].textContent = ending.description;
  updateSaveNote();
  ui['ending-album'].focus({ preventScroll: true });
}

function showDialog(kind) {
  const dialog = ui['panel-dialog'];
  const body = ui['panel-body'];
  ui['panel-title'].textContent = kind === 'log' ? '대화 기록' : '엔딩 모아보기';
  body.replaceChildren();
  if (kind === 'log') {
    for (const [name, text] of current.history) {
      const entry = document.createElement('p');
      entry.className = 'log-entry';
      if (name) {
        const nameplate = document.createElement('strong');
        nameplate.textContent = name;
        entry.append(nameplate);
      }
      entry.append(text);
      body.append(entry);
    }
  } else {
    const list = document.createElement('ol');
    list.className = 'album-list';
    for (const [id, ending] of Object.entries(novel.endings)) {
      const card = document.createElement('li');
      const label = document.createElement('strong');
      card.className = 'album-card';
      label.textContent = seen.has(id) ? ending.title : '아직 만나지 않은 결말';
      card.append(label);
      if (seen.has(id)) {
        const detail = document.createElement('p');
        detail.textContent = ending.description;
        card.append(detail);
      }
      list.append(card);
    }
    body.append(list);
  }
  dialog.showModal();
  if (kind === 'log') dialog.scrollTop = dialog.scrollHeight;
}

ui.start.addEventListener('click', start);
ui.resume.addEventListener('click', () => renderPassage(true));
ui.home.addEventListener('click', () => showTitle());
ui.next.addEventListener('click', advance);
ui.log.addEventListener('click', () => showDialog('log'));
ui.album.addEventListener('click', () => showDialog('album'));
ui['ending-album'].addEventListener('click', () => showDialog('album'));
ui['ending-home'].addEventListener('click', () => showTitle());
ui['play-panel'].querySelector('.dialogue').addEventListener('click', (event) => {
  if (!event.target.closest('button') && !window.getSelection()?.toString()) advance();
});

document.addEventListener('keydown', (event) => {
  if (screen !== 'play' || ui['panel-dialog'].open || event.repeat || event.altKey || event.ctrlKey
    || event.metaKey || !['Enter', ' '].includes(event.key) || event.target.closest?.('button, input')) return;
  if (!ui.choices.hidden) return;
  event.preventDefault();
  advance();
});

showTitle(false);
window.addEventListener('load', () => {
  for (const [key, source] of Object.entries(novel.art)) {
    if (key === 'cafe') continue;
    new Image().src = source;
  }
}, { once: true });
