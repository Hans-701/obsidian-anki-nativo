"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => ObsidianAnkiPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian3 = require("obsidian");

// src/StudyView.ts
var import_obsidian = require("obsidian");

// src/parser.ts
function generateId(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash << 5) - hash + text.charCodeAt(i);
    hash = hash & hash;
  }
  return Math.abs(hash).toString();
}
function parseAnkiBlocks(fileContent) {
  const cards = [];
  const lines = fileContent.split("\n");
  let insideBlock = false;
  let currentBlock = [];
  let insideOcc = false;
  let occBlock = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line === "```anki-occlusion") {
      insideOcc = true;
      occBlock = [];
      continue;
    }
    if (line === "```" && insideOcc) {
      insideOcc = false;
      try {
        const data = JSON.parse(occBlock.join("\n"));
        if (!data.shapes || data.shapes.length === 0)
          continue;
        const groups = new Set(data.shapes.map((s) => s.groupId));
        groups.forEach((groupId) => {
          const cardData = { ...data, targetGroupId: groupId };
          cards.push({
            id: generateId(data.image + groupId.toString()),
            // DNI permanente
            deck: "Default",
            type: "image-occlusion",
            front: JSON.stringify(cardData),
            back: ""
          });
        });
      } catch (e) {
      }
      continue;
    }
    if (insideOcc) {
      occBlock.push(line);
      continue;
    }
    if (!line && !insideBlock)
      continue;
    if (line === "ANKI") {
      insideBlock = true;
      currentBlock = [];
      continue;
    }
    if (line === "END" && insideBlock) {
      insideBlock = false;
      const innerText = currentBlock.join("\n");
      let type = "b\xE1sico";
      let f = "";
      let b = "";
      if (innerText.includes("#b\xE1sico")) {
        const p = innerText.split("#b\xE1sico");
        f = p[0].trim();
        b = p[1].trim();
      } else if (innerText.includes("#anidado") || innerText.includes("==")) {
        type = "anidado";
        let cleanText = innerText.replace("#anidado", "").trim();
        f = cleanText.replace(/==([^=]+)==/g, "==[...]==");
        b = cleanText;
      } else {
        f = innerText;
        b = "N/A";
      }
      cards.push({ id: generateId(f + b), deck: "Default", type, front: f, back: b });
      continue;
    }
    if (insideBlock) {
      currentBlock.push(line);
    } else {
      if (line.includes(" -> ")) {
        const p = line.split(" -> ");
        cards.push({ id: generateId(p[0] + p[1]), deck: "Default", type: "b\xE1sico_l\xEDnea", front: p[0].trim(), back: p[1].trim() });
      } else if (line.includes(" <=> ")) {
        const p = line.split(" <=> ");
        cards.push({ id: generateId(p[0] + p[1]), deck: "Default", type: "bidireccional", front: p[0].trim(), back: p[1].trim() });
      } else if (line.includes("==")) {
        let f = line.replace(/==([^=]+)==/g, "==[...]==");
        cards.push({ id: generateId(f + line), deck: "Default", type: "anidado", front: f, back: line });
      }
    }
  }
  return cards;
}

// src/scanner.ts
var VaultScanner = class {
  constructor(app) {
    this.app = app;
  }
  async scanDecks() {
    const allFiles = this.app.vault.getMarkdownFiles();
    const ankiFiles = allFiles.filter((file) => file.path.startsWith("ANKI/"));
    let decks = {};
    for (const file of ankiFiles) {
      let relativePath = file.path.replace(/^ANKI\//, "").replace(/\.md$/, "");
      let deckName = relativePath.replace(/\//g, "::");
      if (!deckName)
        deckName = "Default";
      const content = await this.app.vault.cachedRead(file);
      const cards = parseAnkiBlocks(content);
      if (cards.length > 0) {
        if (!decks[deckName])
          decks[deckName] = [];
        cards.forEach((card) => {
          card.deck = deckName;
          decks[deckName].push(card);
        });
      }
    }
    return decks;
  }
};

// src/StudyView.ts
var VIEW_TYPE_STUDY = "anki-study-view";
var StudyView = class extends import_obsidian.ItemView {
  constructor(leaf, scheduler) {
    super(leaf);
    this.allDecks = {};
    this.activeQueue = [];
    this.currentCardIndex = 0;
    this.currentDeck = null;
    this.expandedDecks = /* @__PURE__ */ new Set();
    this.scanner = new VaultScanner(this.app);
    this.scheduler = scheduler;
  }
  getViewType() {
    return VIEW_TYPE_STUDY;
  }
  getDisplayText() {
    return "Anki Home";
  }
  async onOpen() {
    await this.renderHome();
  }
  async renderHome() {
    this.currentDeck = null;
    const container = this.containerEl.children[1];
    container.empty();
    this.allDecks = await this.scanner.scanDecks();
    const now = Date.now();
    const homeWrapper = container.createDiv({ cls: "anki-home-wrapper" });
    const headerDiv = homeWrapper.createDiv({ cls: "anki-home-header-row" });
    headerDiv.createDiv({ cls: "anki-header-spacer" });
    headerDiv.createEl("h1", { text: "\u{1F4DA} Mis Mazos", cls: "anki-home-title", attr: { style: "margin: 0;" } });
    const btnGroup = headerDiv.createDiv({ attr: { style: "display: flex; gap: 8px; width: 120px; justify-content: flex-end;" } });
    const btnRefresh = btnGroup.createEl("button", { cls: "anki-btn-back", text: "\u{1F504}" });
    btnRefresh.onclick = () => this.renderHome();
    const btnStats = btnGroup.createEl("button", { cls: "anki-btn-back", text: "\u{1F4CA}" });
    btnStats.onclick = () => this.renderStats();
    const table = homeWrapper.createDiv({ cls: "anki-deck-table" });
    const tHead = table.createDiv({ cls: "anki-deck-row anki-deck-header" });
    tHead.createDiv({ text: "Mazo", cls: "anki-deck-name" });
    const tCounts = tHead.createDiv({ cls: "anki-deck-counts" });
    tCounts.createSpan({ text: "Nuevas", cls: "count-col count-header blue" });
    tCounts.createSpan({ text: "Aprender", cls: "count-col count-header red" });
    tCounts.createSpan({ text: "Repasar", cls: "count-col count-header green" });
    const deckStats = {};
    let hasDecks = false;
    for (const [deckName, cards] of Object.entries(this.allDecks)) {
      hasDecks = true;
      let n = 0, l = 0, r = 0;
      for (const card of cards) {
        const data = this.scheduler.data.cards[card.id];
        if (!data || data.state === "new")
          n++;
        else if (data.state === "learning" || data.state === "relearning")
          l++;
        else if (data.state === "review" && data.dueDate <= now)
          r++;
      }
      const parts = deckName.split("::");
      let currentPath = "";
      for (let i = 0; i < parts.length; i++) {
        currentPath = currentPath ? currentPath + "::" + parts[i] : parts[i];
        if (!deckStats[currentPath])
          deckStats[currentPath] = { newCount: 0, learnCount: 0, reviewCount: 0, cards: [] };
        deckStats[currentPath].newCount += n;
        deckStats[currentPath].learnCount += l;
        deckStats[currentPath].reviewCount += r;
        deckStats[currentPath].cards.push(...cards);
      }
    }
    if (!hasDecks)
      return;
    const sortedDecks = Object.keys(deckStats).sort();
    for (const deckName of sortedDecks) {
      const parts = deckName.split("::");
      let isHidden = false;
      let checkPath = "";
      for (let i = 0; i < parts.length - 1; i++) {
        checkPath = checkPath ? checkPath + "::" + parts[i] : parts[i];
        if (!this.expandedDecks.has(checkPath))
          isHidden = true;
      }
      if (isHidden)
        continue;
      const stats = deckStats[deckName];
      const row = table.createDiv({ cls: "anki-deck-row" });
      const nameContainer = row.createDiv({ cls: "anki-deck-name" });
      nameContainer.style.paddingLeft = `${(parts.length - 1) * 20}px`;
      if (sortedDecks.some((d) => d !== deckName && d.startsWith(deckName + "::"))) {
        const toggle = nameContainer.createSpan({ cls: "anki-deck-toggle" });
        toggle.innerHTML = this.expandedDecks.has(deckName) ? "\u25BC&#xFE0E;" : "\u25B6&#xFE0E;";
        toggle.onclick = (e) => {
          e.stopPropagation();
          this.expandedDecks.has(deckName) ? this.expandedDecks.delete(deckName) : this.expandedDecks.add(deckName);
          this.renderHome();
        };
      } else {
        nameContainer.createSpan({ cls: "anki-deck-toggle-empty" });
      }
      nameContainer.createSpan({ text: parts[parts.length - 1] });
      row.onclick = () => this.startStudy(deckName, stats.cards);
      const countsEl = row.createDiv({ cls: "anki-deck-counts" });
      countsEl.createSpan({ text: stats.newCount.toString(), cls: `count-col ${stats.newCount > 0 ? "count-new" : "count-zero"}` });
      countsEl.createSpan({ text: stats.learnCount.toString(), cls: `count-col ${stats.learnCount > 0 ? "count-learn" : "count-zero"}` });
      countsEl.createSpan({ text: stats.reviewCount.toString(), cls: `count-col ${stats.reviewCount > 0 ? "count-review" : "count-zero"}` });
    }
  }
  async renderStats() {
    const container = this.containerEl.children[1];
    container.empty();
    const wrapper = container.createDiv({ cls: "anki-home-wrapper" });
    const topBar = wrapper.createDiv({ cls: "anki-study-topbar" });
    const backBtn = topBar.createEl("button", { cls: "anki-btn-back" });
    backBtn.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg> Volver`;
    backBtn.onclick = () => this.renderHome();
    topBar.createEl("strong", { text: "Estad\xEDsticas Globales", cls: "anki-deck-title" });
    topBar.createDiv({ cls: "anki-topbar-spacer" });
    let totalCards = 0, newCards = 0, learningCards = 0, reviewCards = 0;
    for (const cards of Object.values(this.allDecks)) {
      for (const card of cards) {
        totalCards++;
        const data = this.scheduler.data.cards[card.id];
        if (!data || data.state === "new")
          newCards++;
        else if (data.state === "learning" || data.state === "relearning")
          learningCards++;
        else if (data.state === "review")
          reviewCards++;
      }
    }
    const statsArea = wrapper.createDiv({ cls: "anki-stats-area" });
    statsArea.createEl("h2", { text: `Total de Tarjetas: ${totalCards}` });
    if (totalCards > 0) {
      const pNew = newCards / totalCards * 100;
      const pLearn = learningCards / totalCards * 100;
      const pRev = reviewCards / totalCards * 100;
      const barContainer = statsArea.createDiv({ cls: "anki-stats-bar-container" });
      if (pRev > 0)
        barContainer.createDiv({ cls: "stats-bar bg-green", text: `${Math.round(pRev)}%`, attr: { style: `width: ${pRev}%` } });
      if (pLearn > 0)
        barContainer.createDiv({ cls: "stats-bar bg-red", text: `${Math.round(pLearn)}%`, attr: { style: `width: ${pLearn}%` } });
      if (pNew > 0)
        barContainer.createDiv({ cls: "stats-bar bg-blue", text: `${Math.round(pNew)}%`, attr: { style: `width: ${pNew}%` } });
      const legend = statsArea.createDiv({ cls: "anki-stats-legend" });
      const l1 = legend.createDiv();
      l1.innerHTML = `<span class="dot bg-green"></span> Maduras/Repaso: <b>${reviewCards}</b> (${Math.round(pRev)}%)`;
      const l2 = legend.createDiv();
      l2.innerHTML = `<span class="dot bg-red"></span> En Aprendizaje: <b>${learningCards}</b> (${Math.round(pLearn)}%)`;
      const l3 = legend.createDiv();
      l3.innerHTML = `<span class="dot bg-blue"></span> Nuevas: <b>${newCards}</b> (${Math.round(pNew)}%)`;
    } else {
      statsArea.createEl("p", { text: "No hay tarjetas para mostrar estad\xEDsticas." });
    }
  }
  async startStudy(deckName, allDeckCards) {
    this.currentDeck = deckName;
    const now = Date.now();
    this.activeQueue = allDeckCards.filter((card) => {
      const data = this.scheduler.data.cards[card.id];
      return !data || data.dueDate <= now || data.state === "learning" || data.state === "relearning";
    });
    this.currentCardIndex = 0;
    if (this.activeQueue.length === 0) {
      this.showFinishedScreen(this.containerEl.children[1]);
      return;
    }
    this.showCard();
  }
  async showCard() {
    const container = this.containerEl.children[1];
    container.empty();
    const studyWrapper = container.createDiv({ cls: "anki-study-wrapper" });
    const card = this.activeQueue[this.currentCardIndex];
    const topBar = studyWrapper.createDiv({ cls: "anki-study-topbar" });
    const backBtn = topBar.createEl("button", { cls: "anki-btn-back" });
    backBtn.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg> Volver`;
    backBtn.onclick = () => this.renderHome();
    topBar.createEl("strong", { text: this.currentDeck || "Estudiando", cls: "anki-deck-title" });
    topBar.createDiv({ cls: "anki-topbar-spacer" });
    const progressContainer = studyWrapper.createDiv({ cls: "anki-progress-bg" });
    progressContainer.createDiv({ cls: "anki-progress-fill", attr: { style: `width: ${this.currentCardIndex / this.activeQueue.length * 100}%` } });
    const cardStage = studyWrapper.createDiv({ cls: "anki-card-stage" });
    const cardArea = cardStage.createDiv({ cls: "anki-card-area" });
    if (card.type === "image-occlusion") {
      const data = JSON.parse(card.front);
      const mode = data.mode || "hide-all-guess-one";
      const targetGroupId = data.targetGroupId;
      const imgViewport = cardArea.createDiv({ cls: "occlusion-viewport" });
      const imgContainer = imgViewport.createDiv({ cls: "occlusion-container" });
      const imgFile = this.app.metadataCache.getFirstLinkpathDest(data.image, "");
      if (imgFile) {
        imgContainer.createEl("img", { attr: { src: this.app.vault.getResourcePath(imgFile) }, cls: "occlusion-img-fit" });
        const boxElements = [];
        data.shapes.forEach((shape) => {
          const isTarget = shape.groupId === targetGroupId;
          const box = imgContainer.createDiv({ cls: "occlusion-box" });
          box.style.left = shape.x + "%";
          box.style.top = shape.y + "%";
          box.style.width = shape.w + "%";
          box.style.height = shape.h + "%";
          if (isTarget) {
            box.classList.add("occlusion-target");
          } else if (mode === "hide-one-guess-one") {
            box.style.display = "none";
          }
          boxElements.push({ el: box, isTarget });
        });
        const btnFlip = studyWrapper.createEl("button", { text: "Revelar Respuesta", cls: "anki-btn-flip" });
        btnFlip.onclick = () => {
          boxElements.forEach((b) => {
            if (b.isTarget)
              b.el.style.display = "none";
          });
          btnFlip.style.display = "none";
          this.drawCalificationButtons(studyWrapper, card);
        };
      }
    } else {
      const frontDiv = cardArea.createDiv({ cls: "anki-front" });
      await import_obsidian.MarkdownRenderer.renderMarkdown(card.front, frontDiv, "", this);
      const btnFlip = studyWrapper.createEl("button", { text: "Mostrar Respuesta", cls: "anki-btn-flip" });
      btnFlip.onclick = async () => {
        if (card.type === "anidado")
          cardArea.empty();
        else
          cardArea.createEl("hr");
        const backDiv = cardArea.createDiv({ cls: "anki-back" });
        await import_obsidian.MarkdownRenderer.renderMarkdown(card.back, backDiv, "", this);
        btnFlip.style.display = "none";
        this.drawCalificationButtons(studyWrapper, card);
      };
    }
  }
  drawCalificationButtons(container, card) {
    const btnDiv = container.createDiv({ cls: "anki-buttons" });
    const opciones = ["Otra vez", "Dif\xEDcil", "Bien", "F\xE1cil"];
    opciones.forEach((opcion) => {
      const btn = btnDiv.createEl("button", { text: opcion });
      btn.classList.add(`btn-${opcion.replace(" ", "-").toLowerCase()}`, "anki-btn");
      btn.onclick = async () => {
        await this.scheduler.processAnswer(card.id, opcion);
        const updatedData = this.scheduler.data.cards[card.id];
        if (updatedData.state === "learning" || updatedData.state === "relearning") {
          this.activeQueue.push(card);
        }
        this.currentCardIndex++;
        if (this.currentCardIndex >= this.activeQueue.length) {
          this.showFinishedScreen(this.containerEl.children[1]);
        } else {
          this.showCard();
        }
      };
    });
  }
  showFinishedScreen(container) {
    container.empty();
    const wrapper = container.createDiv({ cls: "anki-study-wrapper" });
    const topBar = wrapper.createDiv({ cls: "anki-study-topbar" });
    const backBtn = topBar.createEl("button", { cls: "anki-btn-back" });
    backBtn.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg> Volver al Men\xFA`;
    backBtn.onclick = () => this.renderHome();
    topBar.createDiv({ cls: "anki-topbar-spacer" });
    const successDiv = wrapper.createDiv({ cls: "anki-card-area" });
    successDiv.createEl("h2", { text: "\xA1Has terminado por hoy! \u{1F389}" });
    successDiv.createEl("p", { text: "Est\xE1s al d\xEDa con este mazo." });
  }
};

// src/scheduler.ts
var DEFAULT_DATA = { cards: {} };
var LEARNING_STEPS = [1, 10];
var RELEARNING_STEPS = [10];
var GRADUATING_IVL = 1;
var EASY_IVL = 4;
var STARTING_EASE = 2500;
var NEW_INTERVAL_MULTIPLIER = 0;
var Scheduler = class {
  constructor(plugin) {
    this.plugin = plugin;
  }
  async loadData() {
    this.data = Object.assign({}, DEFAULT_DATA, await this.plugin.loadData());
  }
  async saveData() {
    await this.plugin.saveData(this.data);
  }
  async processAnswer(cardId, answer) {
    let card = this.data.cards[cardId];
    if (!card) {
      card = { state: "new", step: 0, interval: 0, ease: STARTING_EASE, dueDate: Date.now(), lapses: 0 };
    }
    const now = Date.now();
    const MINUTE = 60 * 1e3;
    const DAY = 24 * 60 * MINUTE;
    if (card.state === "new" || card.state === "learning") {
      card.state = "learning";
      if (answer === "Otra vez") {
        card.step = 0;
        card.dueDate = now + LEARNING_STEPS[card.step] * MINUTE;
      } else if (answer === "Dif\xEDcil") {
        const currentDelay = LEARNING_STEPS[card.step];
        card.dueDate = now + currentDelay * 1.5 * MINUTE;
      } else if (answer === "Bien") {
        card.step++;
        if (card.step >= LEARNING_STEPS.length) {
          card.state = "review";
          card.interval = GRADUATING_IVL;
          card.dueDate = now + card.interval * DAY;
        } else {
          card.dueDate = now + LEARNING_STEPS[card.step] * MINUTE;
        }
      } else if (answer === "F\xE1cil") {
        card.state = "review";
        card.interval = EASY_IVL;
        card.dueDate = now + card.interval * DAY;
      }
    } else if (card.state === "review") {
      if (answer === "Otra vez") {
        card.lapses++;
        card.state = "relearning";
        card.step = 0;
        card.ease = Math.max(1300, card.ease - 200);
        card.interval = Math.max(1, Math.round(card.interval * NEW_INTERVAL_MULTIPLIER));
        card.dueDate = now + RELEARNING_STEPS[0] * MINUTE;
      } else if (answer === "Dif\xEDcil") {
        card.ease = Math.max(1300, card.ease - 150);
        card.interval = Math.max(card.interval + 1, Math.round(card.interval * 1.2));
        card.dueDate = now + card.interval * DAY;
      } else if (answer === "Bien") {
        card.interval = Math.max(card.interval + 1, Math.round(card.interval * card.ease / 1e3));
        card.dueDate = now + card.interval * DAY;
      } else if (answer === "F\xE1cil") {
        card.ease += 150;
        card.interval = Math.max(card.interval + 1, Math.round(card.interval * card.ease * 1.3 / 1e3));
        card.dueDate = now + card.interval * DAY;
      }
    } else if (card.state === "relearning") {
      if (answer === "Otra vez") {
        card.step = 0;
        card.dueDate = now + RELEARNING_STEPS[0] * MINUTE;
      } else if (answer === "Dif\xEDcil") {
        card.dueDate = now + RELEARNING_STEPS[card.step] * 1.5 * MINUTE;
      } else if (answer === "Bien") {
        card.step++;
        if (card.step >= RELEARNING_STEPS.length) {
          card.state = "review";
          card.dueDate = now + card.interval * DAY;
        } else {
          card.dueDate = now + RELEARNING_STEPS[card.step] * MINUTE;
        }
      } else if (answer === "F\xE1cil") {
        card.state = "review";
        card.interval = card.interval + 1;
        card.dueDate = now + card.interval * DAY;
      }
    }
    this.data.cards[cardId] = card;
    await this.saveData();
  }
};

// src/OcclusionModal.ts
var import_obsidian2 = require("obsidian");
var HANDLE_SIZE = 8;
var OcclusionModal = class extends import_obsidian2.Modal {
  constructor(app, editor) {
    super(app);
    this.imageName = "";
    this.mode = "hide-all-guess-one";
    this.rects = [];
    this.selectedIndices = /* @__PURE__ */ new Set();
    this.isDrawing = false;
    this.isResizing = false;
    this.resizeHandle = null;
    this.startX = 0;
    this.startY = 0;
    this.editor = editor;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: "Editor de Oclusi\xF3n Pro" });
    const inputDiv = contentEl.createDiv({ cls: "occlusion-input-area" });
    const input = inputDiv.createEl("input", { type: "text", placeholder: "Nombre de imagen..." });
    const modeSelect = inputDiv.createEl("select", { attr: { style: "padding: 8px;" } });
    modeSelect.createEl("option", { text: "Ocultar Todos, Adivinar Uno", value: "hide-all-guess-one" });
    modeSelect.createEl("option", { text: "Ocultar Uno, Adivinar Uno", value: "hide-one-guess-one" });
    modeSelect.onchange = () => this.mode = modeSelect.value;
    const btnLoad = inputDiv.createEl("button", { text: "Cargar", cls: "anki-btn btn-f\xE1cil" });
    const canvasContainer = contentEl.createDiv({ cls: "occlusion-editor-container" });
    btnLoad.onclick = () => {
      this.imageName = input.value;
      this.loadImage(canvasContainer);
    };
    this.scope.register(["Mod"], "Delete", () => this.deleteSelected());
    this.scope.register([], "Delete", () => this.deleteSelected());
    this.scope.register([], "Backspace", () => this.deleteSelected());
  }
  loadImage(container) {
    container.empty();
    const imgFile = this.app.metadataCache.getFirstLinkpathDest(this.imageName, "");
    if (!imgFile)
      return;
    this.img = new Image();
    this.img.src = this.app.vault.getResourcePath(imgFile);
    this.img.onload = () => {
      this.canvas = container.createEl("canvas");
      const scale = Math.min(1, 700 / this.img.width, 500 / this.img.height);
      this.canvas.width = this.img.width * scale;
      this.canvas.height = this.img.height * scale;
      this.ctx = this.canvas.getContext("2d");
      this.redraw();
      this.setupCanvasEvents();
      const controls = container.createDiv({ attr: { style: "display:flex; gap:10px; justify-content:center; margin-top:10px;" } });
      const btnSave = controls.createEl("button", { text: "Guardar en Nota", cls: "anki-btn btn-bien" });
      btnSave.onclick = () => this.saveToNote();
      this.btnGroupAction = controls.createEl("button", { text: "Selecciona cajas...", cls: "anki-btn btn-dif\xEDcil" });
      this.btnGroupAction.disabled = true;
      this.btnGroupAction.onclick = () => this.handleGroupAction();
      const btnClear = controls.createEl("button", { text: "Borrar Todo", cls: "anki-btn btn-otra-vez" });
      btnClear.onclick = () => {
        this.rects = [];
        this.selectedIndices.clear();
        this.redraw();
        this.updateGroupButton();
      };
    };
  }
  setupCanvasEvents() {
    this.canvas.onmousedown = (e) => {
      const { mouseX, mouseY } = this.getMousePos(e);
      if (this.selectedIndices.size === 1) {
        const idx = Array.from(this.selectedIndices)[0];
        this.resizeHandle = this.getHitHandle(mouseX, mouseY, this.rects[idx]);
        if (this.resizeHandle) {
          this.isResizing = true;
          this.startX = mouseX;
          this.startY = mouseY;
          return;
        }
      }
      const hitIndex = this.rects.findIndex((r) => this.isMouseInRect(mouseX, mouseY, r));
      if (hitIndex !== -1) {
        if (!e.shiftKey && !this.selectedIndices.has(hitIndex))
          this.selectedIndices.clear();
        this.selectedIndices.add(hitIndex);
        this.canvas.style.cursor = "move";
      } else {
        this.isDrawing = true;
        this.selectedIndices.clear();
        this.startX = mouseX;
        this.startY = mouseY;
        this.canvas.style.cursor = "crosshair";
      }
      this.redraw();
      this.updateGroupButton();
    };
    this.canvas.onmousemove = (e) => {
      const { mouseX, mouseY } = this.getMousePos(e);
      if (this.isResizing && this.resizeHandle) {
        const idx = Array.from(this.selectedIndices)[0];
        this.applyResize(mouseX, mouseY, idx);
        this.redraw();
      } else if (this.isDrawing) {
        this.redraw();
        this.ctx.fillStyle = "rgba(255, 238, 187, 0.5)";
        this.ctx.fillRect(this.startX, this.startY, mouseX - this.startX, mouseY - this.startY);
      } else {
        if (this.selectedIndices.size === 1) {
          const idx = Array.from(this.selectedIndices)[0];
          const handle = this.getHitHandle(mouseX, mouseY, this.rects[idx]);
          if (handle) {
            this.canvas.style.cursor = this.getCursorForHandle(handle);
            return;
          }
        }
        const hit = this.rects.some((r) => this.isMouseInRect(mouseX, mouseY, r));
        this.canvas.style.cursor = hit ? "pointer" : "default";
      }
    };
    this.canvas.onmouseup = (e) => {
      const { mouseX, mouseY } = this.getMousePos(e);
      if (this.isDrawing) {
        this.isDrawing = false;
        const rect = this.pixelsToPercent(this.startX, this.startY, mouseX, mouseY);
        if (rect.w > 1 && rect.h > 1) {
          const nextId = this.rects.length > 0 ? Math.max(...this.rects.map((r) => r.groupId)) + 1 : 1;
          this.rects.push({ ...rect, groupId: nextId });
          this.normalizeGroupIds();
        }
      }
      this.isResizing = false;
      this.resizeHandle = null;
      this.redraw();
    };
  }
  getMousePos(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    return { mouseX: (e.clientX - rect.left) * scaleX, mouseY: (e.clientY - rect.top) * scaleY };
  }
  isMouseInRect(mouseX, mouseY, r) {
    const p = this.percentToPixels(r);
    return mouseX >= p.px && mouseX <= p.px + p.pw && mouseY >= p.py && mouseY <= p.py + p.ph;
  }
  pixelsToPercent(x1, y1, x2, y2) {
    return {
      x: Math.min(x1, x2) / this.canvas.width * 100,
      y: Math.min(y1, y2) / this.canvas.height * 100,
      w: Math.abs(x2 - x1) / this.canvas.width * 100,
      h: Math.abs(y2 - y1) / this.canvas.height * 100
    };
  }
  percentToPixels(r) {
    return {
      px: r.x / 100 * this.canvas.width,
      py: r.y / 100 * this.canvas.height,
      pw: r.w / 100 * this.canvas.width,
      ph: r.h / 100 * this.canvas.height
    };
  }
  getHitHandle(mouseX, mouseY, r) {
    const p = this.percentToPixels(r);
    const hs = HANDLE_SIZE / 2;
    const handles = {
      tl: [p.px, p.py],
      t: [p.px + p.pw / 2, p.py],
      tr: [p.px + p.pw, p.py],
      r: [p.px + p.pw, p.py + p.ph / 2],
      br: [p.px + p.pw, p.ph + p.py],
      b: [p.px + p.pw / 2, p.ph + p.py],
      bl: [p.px, p.ph + p.py],
      l: [p.px, p.py + p.ph / 2]
    };
    for (const [key, [hx, hy]] of Object.entries(handles)) {
      if (mouseX >= hx - hs && mouseX <= hx + hs && mouseY >= hy - hs && mouseY <= hy + hs)
        return key;
    }
    return null;
  }
  applyResize(mouseX, mouseY, idx) {
    var _a, _b, _c, _d;
    const r = this.rects[idx];
    const p = this.percentToPixels(r);
    let curX2 = p.px + p.pw;
    let curY2 = p.py + p.ph;
    if ((_a = this.resizeHandle) == null ? void 0 : _a.includes("t"))
      p.py = mouseY;
    if ((_b = this.resizeHandle) == null ? void 0 : _b.includes("b"))
      curY2 = mouseY;
    if ((_c = this.resizeHandle) == null ? void 0 : _c.includes("l"))
      p.px = mouseX;
    if ((_d = this.resizeHandle) == null ? void 0 : _d.includes("r"))
      curX2 = mouseX;
    this.rects[idx] = { ...r, ...this.pixelsToPercent(p.px, p.py, curX2, curY2) };
  }
  getCursorForHandle(handle) {
    switch (handle) {
      case "tl":
      case "br":
        return "nwse-resize";
      case "tr":
      case "bl":
        return "nesw-resize";
      case "t":
      case "b":
        return "ns-resize";
      case "l":
      case "r":
        return "ew-resize";
      default:
        return "default";
    }
  }
  updateGroupButton() {
    if (this.selectedIndices.size > 1) {
      this.btnGroupAction.innerText = `\u{1F517} Agrupar (${this.selectedIndices.size})`;
      this.btnGroupAction.disabled = false;
    } else if (this.selectedIndices.size === 1) {
      const idx = Array.from(this.selectedIndices)[0];
      const isGrouped = this.rects.filter((r) => r.groupId === this.rects[idx].groupId).length > 1;
      this.btnGroupAction.innerText = isGrouped ? "\u2702\uFE0F Desagrupar" : "Selecciona m\xE1s...";
      this.btnGroupAction.disabled = !isGrouped;
    } else {
      this.btnGroupAction.innerText = "Selecciona cajas...";
      this.btnGroupAction.disabled = true;
    }
  }
  deleteSelected() {
    if (this.selectedIndices.size === 0)
      return;
    Array.from(this.selectedIndices).sort((a, b) => b - a).forEach((i) => this.rects.splice(i, 1));
    this.selectedIndices.clear();
    this.normalizeGroupIds();
    this.redraw();
    this.updateGroupButton();
  }
  handleGroupAction() {
    const indices = Array.from(this.selectedIndices);
    if (indices.length > 1) {
      const minId = Math.min(...indices.map((i) => this.rects[i].groupId));
      indices.forEach((i) => this.rects[i].groupId = minId);
    } else if (indices.length === 1) {
      this.rects[indices[0]].groupId = 9999 + indices[0];
    }
    this.normalizeGroupIds();
    this.selectedIndices.clear();
    this.redraw();
    this.updateGroupButton();
  }
  normalizeGroupIds() {
    if (this.rects.length === 0)
      return;
    const uniqueSortedIds = [...new Set(this.rects.map((r) => r.groupId))].sort((a, b) => a - b);
    const idMap = new Map(uniqueSortedIds.map((id, index) => [id, index + 1]));
    this.rects.forEach((r) => r.groupId = idMap.get(r.groupId));
  }
  redraw() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.drawImage(this.img, 0, 0, this.canvas.width, this.canvas.height);
    this.rects.forEach((r, index) => {
      const p = this.percentToPixels(r);
      const isSelected = this.selectedIndices.has(index);
      this.ctx.fillStyle = isSelected ? "rgba(43, 130, 217, 0.3)" : "rgba(255, 238, 187, 0.7)";
      this.ctx.fillRect(p.px, p.py, p.pw, p.ph);
      this.ctx.strokeStyle = isSelected ? "#2b82d9" : "#ccaa00";
      this.ctx.lineWidth = isSelected ? 3 : 2;
      this.ctx.strokeRect(p.px, p.py, p.pw, p.ph);
      this.ctx.fillStyle = isSelected ? "#fff" : "#000";
      this.ctx.font = "bold 12px Arial";
      this.ctx.fillText(r.groupId.toString(), p.px + 5, p.py + 15);
      if (isSelected && this.selectedIndices.size === 1) {
        this.drawResizeHandles(p.px, p.py, p.pw, p.ph);
      }
    });
  }
  drawResizeHandles(px, py, pw, ph) {
    this.ctx.fillStyle = "#fff";
    this.ctx.strokeStyle = "#2b82d9";
    this.ctx.lineWidth = 1;
    const hs = HANDLE_SIZE;
    const positions = [
      [px, py],
      [px + pw / 2, py],
      [px + pw, py],
      [px + pw, py + ph / 2],
      [px + pw, py + ph],
      [px + pw / 2, py + ph],
      [px, py + ph],
      [px, py + ph / 2]
    ];
    positions.forEach(([hx, hy]) => {
      this.ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
      this.ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
    });
  }
  saveToNote() {
    const data = { image: this.imageName, mode: this.mode, shapes: this.rects };
    this.editor.replaceSelection(`
\`\`\`anki-occlusion
${JSON.stringify(data)}
\`\`\`
`);
    this.close();
  }
};

// src/main.ts
var ObsidianAnkiPlugin = class extends import_obsidian3.Plugin {
  // TS Fix
  async onload() {
    console.log("Cargando Anki Nativo...");
    this.scheduler = new Scheduler(this);
    await this.scheduler.loadData();
    this.registerView(
      VIEW_TYPE_STUDY,
      (leaf) => new StudyView(leaf, this.scheduler)
    );
    this.addRibbonIcon("layers", "Abrir Anki", () => {
      this.activateView();
    });
    this.addCommand({
      id: "open-anki-study",
      name: "Abrir pesta\xF1a de repaso",
      callback: () => this.activateView()
    });
    this.addCommand({
      id: "open-occlusion-editor",
      name: "Crear nueva Oclusi\xF3n de Imagen (Anki)",
      // TS Fix: Solo pedimos el editor
      editorCallback: (editor) => {
        new OcclusionModal(this.app, editor).open();
      }
    });
  }
  async activateView() {
    const { workspace } = this.app;
    let leaf = null;
    const leaves = workspace.getLeavesOfType(VIEW_TYPE_STUDY);
    if (leaves.length > 0) {
      leaf = leaves[0];
    } else {
      leaf = workspace.getLeaf(true);
      await leaf.setViewState({ type: VIEW_TYPE_STUDY, active: true });
    }
    workspace.revealLeaf(leaf);
  }
};
