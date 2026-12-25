// Reveal Board Game JavaScript
// A guessing game where players reveal tiles to identify features

const LANG_STORAGE_KEY = "staygo.revealBoard.lang";

const I18N = {
    th: {
        pageTitle: "เปิดแผ่นป้าย",
        title: "เปิดแผ่นป้าย",
        subtitle: "อัปโหลดรูป แล้วกด สร้างกระดาน เพื่อเริ่มเล่น",
        labelUpload: "📁 อัปโหลดรูป:",
        labelRows: "📊 แถว (1-30):",
        labelCols: "📐 คอลัมน์ (1-30):",

        undo: "↶ ย้อนเปิดช่อง", prev: "← รูปก่อนหน้า",
        deck: "🗂️ จัดชุดรูป", append: "+ เพิ่มรูป", shuffle: "🔀 สุ่มลำดับ",
        deckHint: "ชื่อไฟล์อาจบอกคำตอบ เมื่อจัดเสร็จให้กดสร้างกระดานเพื่อใช้ชุดนี้",
        up: "เลื่อนขึ้น", down: "เลื่อนลง", remove: "ลบรูป",
        loading: "กำลังตรวจสอบรูป…", skipped: n => `ข้ามไฟล์ที่เปิดไม่ได้ ${n} ไฟล์`,
        scores: "🏆 คะแนนทีม", team: n => `ทีม ${n}`, addTeam: "+ เพิ่มทีม",
        removeTeam: "ลบทีมท้ายสุด", zero: "ล้างคะแนน", confirmZero: "ล้างคะแนนทุกทีม?",
        confirmRemove: "ลบทีมท้ายสุดพร้อมคะแนน?", minus: "ลบหนึ่งแต้ม", plus: "เพิ่มหนึ่งแต้ม",
        btnCreate: "🎮 สร้างกระดาน",
        btnReset: "🔄 รีเซ็ต",
        btnRevealAll: "👁️ เปิดทั้งหมด",
        btnNext: "➡️ รูปถัดไป",
        btnFullscreenEnter: "⛶ เต็มจอ",
        btnFullscreenExit: "⛶ ออกจากเต็มจอ",
        btnHome: "← กลับหน้าหลัก", btnReload: "⟳ โหลดใหม่",

        statCurrent: "รูปปัจจุบัน",
        statTotal: "จำนวนช่องทั้งหมด",
        statRevealed: "เปิดแล้ว",
        statRemaining: "เหลือ",

        placeholder: "📸 อัปโหลดรูปอย่างน้อย 1 รูป แล้วกด Create Board เพื่อเริ่มเล่น",
        imageCount: (n) => `${n} รูป (อัปโหลดแล้ว)` ,

        errInvalidImageType: (name) => `ไฟล์ ${name} ไม่ใช่รูปที่รองรับ (JPG, PNG หรือ WebP)`,
        errNeedUpload: "กรุณาอัปโหลดรูปอย่างน้อย 1 รูปก่อน!",
        errInvalidGrid: "กรุณาใส่จำนวนแถว/คอลัมน์ที่ถูกต้อง (1-30)",
        doneAllTiles: "🎉 เปิดครบทุกช่องแล้ว! เดาถูกไหม?",
        doneAllImages: "🎉 เล่นครบทุกภาพแล้ว!",
        errFullscreen: "โหมดเต็มจอไม่รองรับ หรือถูกบล็อกโดยเบราว์เซอร์",

        rulesHtml: `
            <h3>🎯 วิธีเล่น Reveal Board</h3>
            <p><strong>เกมทายภาพ: ค่อย ๆ เปิดช่องเพื่อเดาว่ารูปคืออะไร!</strong></p>
            <ul>
                <li><strong>เริ่มต้น:</strong> คนคุมเกมอัปโหลดรูป 1 รูปหรือหลายรูป</li>
                <li><strong>ตั้งค่ากริด:</strong> เลือกจำนวนแถวและคอลัมน์ (สูงสุด 30×30)</li>
                <li><strong>สร้างบอร์ด:</strong> ระบบจะวางช่องปิดทับรูปอัตโนมัติ</li>
                <li><strong>เล่น:</strong> ผู้เล่นผลัดกันกดช่องเพื่อเปิดบางส่วนของรูป</li>
                <li><strong>เดา:</strong> หลังเปิดแต่ละครั้ง ลองเดาว่ารูปคืออะไร</li>
                <li><strong>ชนะ:</strong> เดาถูกก่อนที่จะเปิดครบทุกช่อง</li>
                <li>กดย้อนเปิดช่อง หรือ Ctrl/⌘ + Z เพื่อปิดช่องที่เพิ่งเปิด รวมถึงการเปิดทั้งหมดในครั้งเดียว</li>
                <li>เปิดคะแนนทีมเพื่อจดแต้มเองด้วยปุ่ม + และ − คะแนนจะอยู่จนกว่าจะล้างหรือออกจากหน้านี้</li>
                <li><strong>รีเซ็ต:</strong> กดรีเซ็ตเพื่อปิดช่องกลับมาใหม่</li>
                <li><strong>หลายรอบ:</strong> ถ้าอัปโหลดหลายรูป กด “รูปถัดไป” เพื่อไปภาพถัดไป</li>
            </ul>
            <p><strong>💡 ทิป:</strong></p>
            <ul>
                <li>เริ่มด้วยกริดน้อย ๆ (เช่น 5×8) เล่นง่ายขึ้น</li>
                <li>เพิ่มกริดใหญ่ (เช่น 20×30) ให้ท้าทายขึ้น</li>
                <li>เหมาะสำหรับเล่นกับเพื่อน/ทีม และกิจกรรมบนไลฟ์</li>
            </ul>
        `,
    },
    en: {
        pageTitle: "Reveal Board",
        title: "Reveal Board",
        subtitle: "Upload images, then press Create Board to start",
        labelUpload: "📁 Upload images:",
        labelRows: "📊 Rows (1-30):",
        labelCols: "📐 Columns (1-30):",

        undo: "↶ Undo reveal", prev: "← Previous image",
        deck: "🗂️ Manage images", append: "+ Add images", shuffle: "🔀 Shuffle",
        deckHint: "File names may reveal answers. Press Create Board to apply this order.",
        up: "Move up", down: "Move down", remove: "Remove image",
        loading: "Checking images…", skipped: n => `Skipped ${n} unreadable file(s)`,
        scores: "🏆 Team scores", team: n => `Team ${n}`, addTeam: "+ Add team",
        removeTeam: "Remove last team", zero: "Reset scores", confirmZero: "Reset all scores?",
        confirmRemove: "Remove the last team and its score?", minus: "Subtract one point", plus: "Add one point",
        btnCreate: "🎮 Create Board",
        btnReset: "🔄 Reset",
        btnRevealAll: "👁️ Reveal All",
        btnNext: "➡️ Next Image",
        btnFullscreenEnter: "⛶ Fullscreen",
        btnFullscreenExit: "⛶ Exit Fullscreen",
        btnHome: "← Home", btnReload: "⟳ Reload Page",

        statCurrent: "Current Image",
        statTotal: "Total Tiles",
        statRevealed: "Revealed",
        statRemaining: "Remaining",

        placeholder: "📸 Upload one or more photos and create a board to start playing!",
        imageCount: (n) => `${n} image(s) uploaded`,

        errInvalidImageType: (name) => `File ${name} is not a valid image (JPG, PNG, or WebP)`,
        errNeedUpload: "Please upload at least one image first!",
        errInvalidGrid: "Please enter valid numbers for rows (1-30) and columns (1-30)",
        doneAllTiles: "🎉 All tiles revealed! Did you guess the photo?",
        doneAllImages: "🎉 You've completed all images!",
        errFullscreen: "Fullscreen is not supported or was blocked by the browser.",

        rulesHtml: `
            <h3>🎯 How to Play Reveal Board</h3>
            <p><strong>A visual guessing game where everyone reveals tiles to identify the hidden photo!</strong></p>
            <ul>
                <li><strong>Setup:</strong> Host uploads one or more photos (anything fun)</li>
                <li><strong>Configure Grid:</strong> Choose rows and columns (max 30×30)</li>
                <li><strong>Create Board:</strong> Tiles automatically cover the photo</li>
                <li><strong>Play:</strong> Players take turns clicking tiles to reveal parts of the image</li>
                <li><strong>Guess:</strong> After each reveal, try to identify what the photo is</li>
                <li><strong>Win:</strong> Guess correctly before all tiles are revealed</li>
                <li>Undo reveal or Ctrl/⌘ + Z reverses the last move, including Reveal All.</li>
                <li>Use + and − in Team scores to keep score until reset or leaving this page.</li>
                <li><strong>Reset:</strong> Use Reset to cover the tiles again</li>
                <li><strong>Multiple Rounds:</strong> Upload multiple images and use Next Image</li>
            </ul>
            <p><strong>💡 Tips:</strong></p>
            <ul>
                <li>Start with fewer tiles (5×8) for easier games</li>
                <li>Use more tiles (20×30) for challenging rounds</li>
                <li>Great for live streams and group play</li>
            </ul>
        `,
    },
};

function normalizeLang(value) {
    return value === "en" ? "en" : "th";
}

// The site-wide TH/EN switch (/assets/js/i18n.js) decides the language when it's on the page.
function getCurrentLang() {
    if (window.STAYGO_I18N) return normalizeLang(window.STAYGO_I18N.lang);
    const saved = (() => {
        try { return localStorage.getItem(LANG_STORAGE_KEY) || ""; } catch { return ""; }
    })();

    if (saved) return normalizeLang(saved);
    const docLang = (document.documentElement.getAttribute("lang") || "").toLowerCase();
    if (docLang.startsWith("en")) return "en";
    return "th";
}

function setCurrentLang(lang) {
    const normalized = normalizeLang(lang);
    if (window.STAYGO_I18N && window.STAYGO_I18N.lang !== normalized) return window.STAYGO_I18N.set(normalized);
    try { localStorage.setItem(LANG_STORAGE_KEY, normalized); } catch { /* ignore */ }
    document.documentElement.setAttribute("lang", normalized);
    applyI18n(normalized);
}

function t(lang, key, ...args) {
    const pack = I18N[normalizeLang(lang)] || I18N.th;
    const value = pack[key];
    if (typeof value === "function") return value(...args);
    return typeof value === "string" ? value : "";
}

function applyI18n(lang) {
    const normalized = normalizeLang(lang);
    document.title = t(normalized, "pageTitle");

    // Update simple text nodes
    document.querySelectorAll("[data-i18n]").forEach((el) => {
        const key = el.getAttribute("data-i18n");
        if (!key) return;
        const value = t(normalized, key);
        if (value) el.textContent = value;
    });

    // Update HTML blocks
    document.querySelectorAll("[data-i18n-html]").forEach((el) => {
        const key = el.getAttribute("data-i18n-html");
        if (!key) return;
        if (key === "rules") {
            el.innerHTML = t(normalized, "rulesHtml");
        }
    });

    // Buttons managed by JS state
    if (typeof game !== "undefined" && game && typeof game.updateFullscreenButton === "function") {
        game.updateFullscreenButton();
        game.renderDeck();
        game.renderTeams();
        if (game.totalTiles) game.updateStats();
    }

    // Toggle UI state
    document.querySelectorAll(".lang-btn[data-lang]").forEach((btn) => {
        const btnLang = normalizeLang(btn.getAttribute("data-lang"));
        btn.classList.toggle("active", btnLang === normalized);
    });
}

window.addEventListener("staygo:lang", (e) => applyI18n(e.detail));

class RevealBoardGame {
    constructor() {
        this.files = [];
        this.rounds = [];
        this.teams = [{ name: '', score: 0 }, { name: '', score: 0 }];
        this.loading = false;
        this.skipped = 0;
        this.currentImageIndex = 0;
        this.rows = 5;
        this.columns = 8;
        this.totalTiles = 0;
        this.revealedTiles = 0;
        
        this.initializeElements();
        this.setupEventListeners();
    }

    initializeElements() {
        this.playArea = document.getElementById('playArea') || document.getElementById('boardContainer');
        this.undoBtn = document.getElementById('undoBtn');
        this.prevBtn = document.getElementById('prevBtn');
        this.deck = document.getElementById('deck');
        this.imageUpload = document.getElementById('imageUpload');
        this.imageCount = document.getElementById('imageCount');
        this.rowsInput = document.getElementById('rows');
        this.columnsInput = document.getElementById('columns');
        this.boardContainer = document.getElementById('boardContainer');
        this.imagePreview = document.getElementById('imagePreview');
        this.tilesOverlay = document.getElementById('tilesOverlay');
        this.placeholder = document.getElementById('placeholder');
        this.statsPanel = document.getElementById('statsPanel');
        this.resetBtn = document.getElementById('resetBtn');
        this.revealAllBtn = document.getElementById('revealAllBtn');
        this.nextBtn = document.getElementById('nextBtn');
        this.fullscreenBtn = document.getElementById('fullscreenBtn');
        
        // Stats elements
        this.currentImageNumEl = document.getElementById('currentImageNum');
        this.totalTilesEl = document.getElementById('totalTiles');
        this.revealedCountEl = document.getElementById('revealedCount');
        this.remainingCountEl = document.getElementById('remainingCount');

        // Fullscreen state
        this.isFullscreen = false;

        document.addEventListener('fullscreenchange', () => {
            this.isFullscreen = !!document.fullscreenElement;
            this.updateFullscreenButton();
            // Adjust container class when fullscreen is toggled
            if (!this.isFullscreen) {
                this.boardContainer.classList.remove('fullscreen');
            }
        });
    }

    setupEventListeners() {
        this.imageUpload.addEventListener('change', () => this.handleImageUpload(this.imageUpload));
        document.getElementById('createBtn').onclick = () => this.createBoard();
        this.resetBtn.onclick = () => this.resetBoard();
        this.revealAllBtn.onclick = () => this.revealAll();
        this.nextBtn.onclick = () => this.nextImage();
        this.fullscreenBtn.onclick = () => this.toggleFullscreen();
        this.undoBtn.onclick = () => this.undo();
        this.prevBtn.onclick = () => this.showImage(this.currentImageIndex - 1);
        document.addEventListener('keydown', event => {
            if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z' || event.shiftKey ||
                event.target.matches('input, textarea, [contenteditable]') || this.undoBtn.disabled) return;
            event.preventDefault();
            this.undo();
        });
        if (this.deck) this.setupHostControls();

        // Language toggle (if present)
        document.querySelectorAll('.lang-btn[data-lang]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const lang = btn.getAttribute('data-lang') || 'th';
                setCurrentLang(lang);
            });
        });
    }

    setupHostControls() {
        const byId = id => document.getElementById(id);
        byId('appendBtn').onclick = () => {
            const picker = this.imageUpload.cloneNode();
            picker.removeAttribute('id');
            picker.onchange = () => this.handleImageUpload(picker, true);
            picker.click();
        };
        byId('shuffleBtn').onclick = () => {
            for (let i = this.files.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [this.files[i], this.files[j]] = [this.files[j], this.files[i]];
            }
            this.renderDeck();
        };
        byId('addTeam').onclick = () => {
            if (this.teams.length < 8) this.teams.push({ name: '', score: 0 });
            this.renderTeams();
        };
        byId('removeTeam').onclick = () => {
            if (this.teams.length > 2 && confirm(t(getCurrentLang(), 'confirmRemove'))) {
                this.teams.pop();
                this.renderTeams();
            }
        };
        byId('zeroScores').onclick = () => {
            if (!confirm(t(getCurrentLang(), 'confirmZero'))) return;
            this.teams.forEach(team => { team.score = 0; });
            this.renderTeams();
        };
    }

    renderTeams() {
        const panel = document.getElementById('teams');
        if (!panel) return;
        panel.replaceChildren();
        const lang = getCurrentLang();
        this.teams.forEach((team, index) => {
            const row = document.createElement('div');
            const name = document.createElement('input');
            const score = document.createElement('output');
            name.placeholder = t(lang, 'team', index + 1);
            name.setAttribute('aria-label', name.placeholder);
            name.value = team.name;
            name.maxLength = 24;
            score.value = team.score;
            const adjust = delta => {
                const button = document.createElement('button');
                button.textContent = delta > 0 ? '+' : '−';
                button.onclick = () => {
                    team.score += delta;
                    score.value = team.score;
                };
                return button;
            };
            const minus = adjust(-1);
            const plus = adjust(1);
            name.oninput = () => {
                team.name = name.value;
                const label = team.name.trim() || name.placeholder;
                minus.setAttribute('aria-label', label + ' ' + t(lang, 'minus'));
                plus.setAttribute('aria-label', label + ' ' + t(lang, 'plus'));
            };
            name.oninput();
            row.append(name, minus, score, plus);
            panel.append(row);
        });
        document.getElementById('addTeam').disabled = this.teams.length >= 8;
        document.getElementById('removeTeam').disabled = this.teams.length <= 2;
    }

    async handleImageUpload(input, append = false) {
        const files = Array.from(input.files);
        if (!files.length || this.loading) return;
        input.value = '';
        this.loading = true;
        this.skipped = 0;
        this.renderDeck();
        // Validate one at a time to keep the selection order and avoid decoding a full deck at once.
        const accepted = [];
        try {
            for (const file of files) {
                if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) continue;
                const url = URL.createObjectURL(file);
                try {
                    const image = new Image();
                    image.src = url;
                    await image.decode();
                    accepted.push(file);
                } catch {
                    // Unreadable images are counted below. Keep the previous deck if none are usable.
                } finally {
                    URL.revokeObjectURL(url);
                }
            }
            this.skipped = files.length - accepted.length;
            if (accepted.length) this.files = append ? this.files.concat(accepted) : accepted;
        } finally {
            this.loading = false;
            this.renderDeck();
        }
    }

    renderDeck() {
        const lang = getCurrentLang();
        this.imageUpload.disabled = this.loading;
        this.imageCount.textContent = this.loading ? t(lang, 'loading') : [
            this.files.length ? t(lang, 'imageCount', this.files.length) : '',
            this.skipped ? t(lang, 'skipped', this.skipped) : '',
        ].filter(Boolean).join(' · ');
        document.getElementById('createBtn').disabled = this.loading;
        if (!this.deck) return;
        this.deck.hidden = !this.files.length || this.loading;
        document.getElementById('shuffleBtn').disabled = this.files.length < 2;
        const list = document.getElementById('imageList');
        list.replaceChildren();
        this.files.forEach((file, i) => {
            const item = document.createElement('li');
            const label = document.createElement('span');
            label.textContent = (i + 1) + '. ' + file.name;
            item.append(label);
            for (const [icon, key, delta] of [['↑', 'up', -1], ['↓', 'down', 1], ['×', 'remove', 0]]) {
                const button = document.createElement('button');
                button.textContent = icon;
                button.setAttribute('aria-label', t(lang, key) + ' ' + (i + 1));
                const target = i + delta;
                button.disabled = target < 0 || target >= this.files.length;
                button.onclick = () => {
                    if (delta) [this.files[i], this.files[target]] = [this.files[target], this.files[i]];
                    else this.files.splice(i, 1);
                    this.renderDeck();
                    list.children[Math.min(target, this.files.length - 1)]?.querySelector('button:not(:disabled)')?.focus();
                };
                item.append(button);
            }
            list.append(item);
        });
    }

    createBoard() {
        if (this.loading) return;
        if (!this.files.length) return alert(t(getCurrentLang(), 'errNeedUpload'));
        const rows = Number(this.rowsInput.value);
        const columns = Number(this.columnsInput.value);
        if (![rows, columns].every(n => Number.isInteger(n) && n >= 1 && n <= 30)) {
            return alert(t(getCurrentLang(), 'errInvalidGrid'));
        }
        this.rows = rows;
        this.columns = columns;
        this.totalTiles = rows * columns;
        // Editing the next deck never changes the active rounds.
        this.rounds = this.files.map(file => ({ file, moves: [] }));
        if (this.deck) {
            this.deck.open = false;
            document.getElementById('scores').hidden = false;
            document.getElementById('boardActions').hidden = false;
        }
        this.placeholder.style.display = 'none';
        this.boardContainer.classList.add('active');
        this.statsPanel.hidden = false;
        if (!this.deck) this.statsPanel.style.display = 'flex';
        this.fullscreenBtn.disabled = false;
        this.generateTiles();
        this.showImage(0);
    }

    showImage(index) {
        const round = this.rounds[index];
        if (!round) return;
        clearTimeout(this.fanfare);
        this.currentImageIndex = index;
        if (this.imageUrl) URL.revokeObjectURL(this.imageUrl);
        this.imageUrl = URL.createObjectURL(round.file);
        this.imagePreview.removeAttribute('src');
        this.imagePreview.src = this.imageUrl;
        const opened = new Set(round.moves.flat());
        Array.from(this.tilesOverlay.children).forEach((tile, i) => this.setTile(tile, opened.has(i)));
        this.revealedTiles = opened.size;
        this.updateStats();
    }

    generateTiles() {
        // Clear existing tiles
        this.tilesOverlay.innerHTML = '';

        // Set grid template
        this.tilesOverlay.style.gridTemplateRows = `repeat(${this.rows}, minmax(0, 1fr))`;
        this.tilesOverlay.style.gridTemplateColumns = `repeat(${this.columns}, minmax(0, 1fr))`;

        // Compute a font size that scales with grid density
        const maxGrid = Math.max(this.rows, this.columns);
        const fontSize = Math.max(10, Math.min(28, Math.floor(220 / maxGrid)));

        // Create tiles
        let tileNumber = 1;
        for (let row = 0; row < this.rows; row++) {
            for (let col = 0; col < this.columns; col++) {
                const tile = document.createElement('button');
                tile.className = 'tile';
                tile.dataset.row = row;
                tile.dataset.col = col;
                tile.dataset.number = tileNumber;
                
                tile.textContent = tileNumber;
                tile.style.fontSize = `${fontSize}px`;
                
                tile.addEventListener('click', () => this.revealTile(tile));
                
                this.tilesOverlay.appendChild(tile);
                tileNumber++;
            }
        }
    }

    // Presentation only: setTile() has already decided what is open. The tiles pop off (or drop back on) as
    // solid plates in a ripple from one of them. Changing image never animates, so the next one cannot peek through.
    animateTiles(tiles, opening, from) {
        if (!tiles.length || !tiles[0].animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        if (tiles.length > 240) return; // too many layers for a phone
        const [fr, fc] = from ? [Number(from.dataset.row), Number(from.dataset.col)] : [(this.rows - 1) / 2, (this.columns - 1) / 2];
        const reach = Math.hypot(Math.max(fr, this.rows - 1 - fr), Math.max(fc, this.columns - 1 - fc)) || 1;
        for (const tile of tiles) {
            const dr = Number(tile.dataset.row) - fr;
            const dc = Number(tile.dataset.col) - fc;
            const lean = (dc || (Number(tile.dataset.number) % 2 ? 1 : -1)) > 0 ? 1 : -1;
            const flat = 'perspective(700px) translate3d(0,0,0) rotateX(0deg) rotateY(0deg) rotateZ(0deg)';
            const lifted = `perspective(700px) translate3d(0,-6%,90px) rotateX(16deg) rotateY(${lean * -14}deg) rotateZ(0deg)`;
            const gone = `perspective(700px) translate3d(${lean * 45}%,70%,260px) rotateX(-74deg) rotateY(${lean * 38}deg) rotateZ(${lean * 24}deg)`;
            const frames = [
                { transform: flat, opacity: 1, zIndex: 20, easing: 'cubic-bezier(.2,.8,.4,1)' },
                { transform: lifted, opacity: 1, zIndex: 20, offset: 0.3, easing: 'cubic-bezier(.5,0,.9,.6)' },
                { transform: gone, opacity: 0, zIndex: 20 },
            ];
            tile.motion = tile.animate(opening ? frames : [
                { transform: gone, opacity: 0, zIndex: 20, easing: 'cubic-bezier(.1,.6,.4,1)' },
                { transform: lifted, opacity: 1, zIndex: 20, offset: 0.65, easing: 'cubic-bezier(.5,0,.8,.5)' },
                { transform: flat, opacity: 1, zIndex: 20 },
            ], {
                duration: opening ? 520 : 420,
                delay: tiles.length > 1 ? (Math.hypot(dr, dc) / reach) * 420 : 0,
                fill: 'backwards',
            });
        }
    }

    setTile(tile, revealed) {
        tile.motion?.cancel();
        tile.classList.toggle('revealed', revealed);
        tile.disabled = revealed;
    }

    revealTile(tile) {
        if (tile.disabled) return;
        this.rounds[this.currentImageIndex].moves.push([Number(tile.dataset.number) - 1]);
        this.setTile(tile, true);
        this.animateTiles([tile], true, tile);
        this.revealedTiles++;
        this.updateStats();
        window.SFX?.play(this.revealedTiles === this.totalTiles ? 'fanfare' : 'flip');
    }

    undo() {
        const move = this.rounds[this.currentImageIndex]?.moves.pop();
        if (!move) return;
        clearTimeout(this.fanfare);
        const tiles = move.map(i => this.tilesOverlay.children[i]);
        tiles.forEach(tile => this.setTile(tile, false));
        this.animateTiles(tiles, false);
        this.revealedTiles -= move.length;
        this.updateStats();
        window.SFX?.play('flip');
    }

    resetBoard() {
        clearTimeout(this.fanfare);
        this.rounds[this.currentImageIndex].moves = [];
        const opened = Array.from(this.tilesOverlay.children).filter(tile => tile.disabled);
        opened.forEach(tile => this.setTile(tile, false));
        this.animateTiles(opened, false);
        this.revealedTiles = 0;
        this.updateStats();
        window.SFX?.play('shuffle');
    }

    revealAll() {
        const move = [];
        Array.from(this.tilesOverlay.children).forEach((tile, i) => {
            if (!tile.disabled) {
                move.push(i);
                this.setTile(tile, true);
            }
        });
        if (!move.length) return;
        this.animateTiles(move.map(i => this.tilesOverlay.children[i]), true);
        this.rounds[this.currentImageIndex].moves.push(move);
        this.revealedTiles = this.totalTiles;
        this.updateStats();
        window.SFX?.play('drumroll', 0.8);
        this.fanfare = setTimeout(() => window.SFX?.play('fanfare'), 800);
    }

    nextImage() {
        this.showImage(this.currentImageIndex + 1);
    }

    updateStats() {
        this.prevBtn.disabled = this.currentImageIndex === 0;
        this.nextBtn.disabled = this.currentImageIndex >= this.rounds.length - 1;
        this.undoBtn.disabled = this.resetBtn.disabled = this.revealedTiles === 0;
        this.revealAllBtn.disabled = this.revealedTiles === this.totalTiles;
        const status = document.getElementById('roundStatus');
        if (status) status.textContent = this.revealAllBtn.disabled ? t(getCurrentLang(), 'doneAllTiles') : '';
        this.currentImageNumEl.textContent = `${this.currentImageIndex + 1} / ${this.rounds.length}`;
        this.totalTilesEl.textContent = this.totalTiles;
        this.revealedCountEl.textContent = this.revealedTiles;
        this.remainingCountEl.textContent = this.totalTiles - this.revealedTiles;
    }

    async toggleFullscreen() {
        if (!this.boardContainer) return;

        try {
            if (!document.fullscreenElement) {
                await this.playArea.requestFullscreen();
                this.boardContainer.classList.add('fullscreen');
                this.isFullscreen = true;
            } else {
                await document.exitFullscreen();
                this.boardContainer.classList.remove('fullscreen');
                this.isFullscreen = false;
            }
        } catch (error) {
            console.error('Fullscreen toggle failed:', error);
            alert(t(getCurrentLang(), 'errFullscreen'));
        } finally {
            this.updateFullscreenButton();
        }
    }

    updateFullscreenButton() {
        if (!this.fullscreenBtn) return;
        const lang = getCurrentLang();
        this.fullscreenBtn.textContent = this.isFullscreen ? t(lang, 'btnFullscreenExit') : t(lang, 'btnFullscreenEnter');
    }
}

// Global game instance
let game;

// Initialize game when page loads
window.addEventListener('load', function () {
    game = new RevealBoardGame();

    // Initial language apply
    applyI18n(getCurrentLang());
});
