const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
if (tg) {
    tg.ready();
    tg.expand();
}

const SAVE_KEY = 'pharma_save_v2';

let gameState = {
    money: 100,
    boxes: [],
    shelves: {}
};

let shopNav = {
    level: 'groups',
    selectedGroup: null,
    selectedDrugId: null
};

let currentCustomer = null;

function haptic(type) {
    if (!tg || !tg.HapticFeedback) return;
    if (type === 'success' || type === 'error' || type === 'warning') {
        tg.HapticFeedback.notificationOccurred(type);
    } else if (type === 'medium') {
        tg.HapticFeedback.impactOccurred('medium');
    } else {
        tg.HapticFeedback.impactOccurred('light');
    }
}

function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => { el.style.display = 'none'; }, 2500);
}

function updateHeader() {
    document.getElementById('moneyDisplay').textContent = gameState.money;
    const badge = document.getElementById('boxesBadge');
    if (gameState.boxes.length > 0) {
        badge.style.display = 'inline-block';
        badge.textContent = gameState.boxes.length;
    } else {
        badge.style.display = 'none';
    }
}
function saveGame() {
    const statusEl = document.getElementById('syncStatus');
    statusEl.textContent = 'Сохранение...';
    const raw = JSON.stringify(gameState);
    localStorage.setItem(SAVE_KEY, raw);

    if (tg && tg.CloudStorage) {
        tg.CloudStorage.setItem(SAVE_KEY, raw, (err, ok) => {
            statusEl.textContent = (!err && ok) ? 'Облако ✓' : 'Сохранено ✓';
        });
    } else {
        statusEl.textContent = 'Сохранено ✓';
    }
}

function loadGame(callback) {
    const statusEl = document.getElementById('syncStatus');
    if (tg && tg.CloudStorage) {
        tg.CloudStorage.getItem(SAVE_KEY, (err, val) => {
            if (!err && val) {
                try { gameState = JSON.parse(val); } catch(e) {}
                statusEl.textContent = 'Облако ✓';
            } else {
                const local = localStorage.getItem(SAVE_KEY);
                if (local) { try { gameState = JSON.parse(local); } catch(e) {} }
                statusEl.textContent = 'Новая смена';
            }
            updateHeader();
            if (callback) callback();
        });
    } else {
        const local = localStorage.getItem(SAVE_KEY);
        if (local) { try { gameState = JSON.parse(local); } catch(e) {} }
        statusEl.textContent = 'Тест-режим';
        updateHeader();
        if (callback) callback();
    }
}

function resetProgress() {
    if (!confirm('Сбросить прогресс и начать заново со 100 $?')) return;
    gameState = { money: 100, boxes: [], shelves: {} };
    currentCustomer = null;
    saveGame();
    updateHeader();
    showToast('Прогресс сброшен!');
}

function startGame() {
    haptic('success');
    document.getElementById('bottomNav').classList.add('visible');
    switchTab('shop');
}

function switchTab(tab) {
    haptic('light');
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));

    document.getElementById(`screen-${tab}`).classList.add('active');
    document.getElementById(`nav-${tab}`).classList.add('active');

    document.body.className = (tab === 'cashier') ? 'bg-cashier' : 'bg-storage';

    if (tab === 'shop') renderShop();
    if (tab === 'sort') renderSort();
    if (tab === 'cashier') renderCashier();
}
function renderShop() {
    const container = document.getElementById('shopContainer');
    container.innerHTML = '';

    if (shopNav.level === 'groups') {
        container.innerHTML += `
            <div class="px-box info-card" style="font-size:13px;">
                Выбери фармакологическую группу для закупки со склада:
            </div>
        `;

        SHELF_GROUPS.forEach((grp, idx) => {
            const countInGroup = DRUGS_DB.filter(d => d.group === grp).length;
            const colors = ['red', 'orange', 'blue', 'green', 'red', 'orange'];
            const btn = document.createElement('button');
            btn.className = 'strip-btn';
            btn.innerHTML = `
                <div class="strip-icon ${colors[idx % colors.length]}">+</div>
                <div class="strip-content">
                    <div class="strip-title">${grp}</div>
                    <div class="strip-sub">Препаратов в группе: ${countInGroup}</div>
                </div>
            `;
            btn.onclick = () => {
                haptic('light');
                shopNav.level = 'drugs';
                shopNav.selectedGroup = grp;
                renderShop();
            };
            container.appendChild(btn);
        });
    } 
    else if (shopNav.level === 'drugs') {
        const backBtn = document.createElement('button');
        backBtn.className = 'px-btn white';
        backBtn.textContent = '⬅ Назад к группам';
        backBtn.onclick = () => {
            haptic('light');
            shopNav.level = 'groups';
            renderShop();
        };
        container.appendChild(backBtn);

        const drugs = DRUGS_DB.filter(d => d.group === shopNav.selectedGroup);
        drugs.forEach(drug => {
            const onShelf = gameState.shelves[drug.id] ? gameState.shelves[drug.id].count : 0;
            const btn = document.createElement('button');
            btn.className = 'strip-btn';
            btn.innerHTML = `
                <div class="strip-icon blue">💊</div>
                <div class="strip-content">
                    <div class="strip-title">${drug.name}</div>
                    <div class="strip-sub">${drug.latin} • На полке: <b>${onShelf} пач.</b></div>
                </div>
            `;
            btn.onclick = () => {
                haptic('light');
                shopNav.level = 'detail';
                shopNav.selectedDrugId = drug.id;
                renderShop();
            };
            container.appendChild(btn);
        });
    }
    else if (shopNav.level === 'detail') {
        const drug = DRUGS_DB.find(d => d.id === shopNav.selectedDrugId);
        const backBtn = document.createElement('button');
        backBtn.className = 'px-btn white';
        backBtn.textContent = `⬅ Назад в «${drug.group}»`;
        backBtn.onclick = () => {
            haptic('light');
            shopNav.level = 'drugs';
            renderShop();
        };
        container.appendChild(backBtn);

        const card = document.createElement('div');
        card.className = 'px-box info-card';
        card.innerHTML = `
            <h3>${drug.name}</h3>
            <span class="latin-name">${drug.latin}</span>
            <div class="info-section"><span class="info-label">Группа:</span> ${drug.group}</div>
            <div class="info-section"><span class="info-label">Эффекты:</span> ${drug.effects}</div>
            <div class="info-section"><span class="info-label">Показания:</span> ${drug.indications}</div>
            <div class="info-section"><span class="info-label">Побочные:</span> ${drug.sideEffects}</div>
            <div class="info-section"><span class="info-label" style="color:#fda4af;">Противопоказания:</span> ${drug.contraindicationsText}</div>
            <div style="font-weight:700; margin-top:10px; color:#5eead4;">
                Формы выпуска (запомни для кассы!) — ${drug.pricePerPack} $/пач.:
            </div>
        `;

        drug.forms.forEach(form => {
            const formDiv = document.createElement('div');
            formDiv.className = 'form-item';
            formDiv.innerHTML = `<div style="font-weight:700; font-size:13px;">📦 ${form}</div>`;

            const btnRow = document.createElement('div');
            btnRow.className = 'pack-buttons';

            [5, 10, 20].forEach(qty => {
                const totalCost = drug.pricePerPack * qty;
                const buyBtn = document.createElement('button');
                buyBtn.className = 'px-btn green';
                buyBtn.textContent = `+${qty} пач. (${totalCost}$)`;
                buyBtn.disabled = gameState.money < totalCost;
                buyBtn.onclick = () => buyDrug(drug, form, qty, totalCost);
                btnRow.appendChild(buyBtn);
            });

            formDiv.appendChild(btnRow);
            card.appendChild(formDiv);
        });

        container.appendChild(card);
    }
}

function buyDrug(drug, form, qty, totalCost) {
    if (gameState.money < totalCost) {
        haptic('error');
        showToast('Не хватает долларов для закупки!');
        return;
    }
    gameState.money -= totalCost;
    gameState.boxes.push({
        uid: Date.now() + Math.random(),
        drugId: drug.id,
        form: form,
        count: qty
    });
    haptic('success');
    updateHeader();
    saveGame();
    renderShop();
    showToast(`Куплено: ${drug.name} (${qty} пач.)! Разложи во вкладке «Полки».`);
}
function renderSort() {
    const container = document.getElementById('sortContainer');
    container.innerHTML = '';

    if (gameState.boxes.length === 0) {
        container.innerHTML = `
            <div class="px-box info-card" style="text-align:center;">
                <div style="font-size:32px; margin-bottom:8px;">📭</div>
                <b>Коробок в приёмке нет!</b><br>
                <span style="color:var(--text-muted); font-size:13px;">
                    Закупи препараты во вкладке «Закупка» или перейди на «Кассу».
                </span>
            </div>
        `;
    } else {
        container.innerHTML += `
            <div class="px-box info-card" style="font-size:13px;">
                Нажми на коробку и выбери правильную фармакологическую полку:
            </div>
        `;

        gameState.boxes.forEach(box => {
            const drug = DRUGS_DB.find(d => d.id === box.drugId);
            const btn = document.createElement('button');
            btn.className = 'strip-btn';
            btn.innerHTML = `
                <div class="strip-icon orange">📦</div>
                <div class="strip-content">
                    <div class="strip-title">${drug.name} (${box.count} пач.)</div>
                    <div class="strip-sub">${box.form}</div>
                </div>
            `;
            btn.onclick = () => openSortModal(box, drug);
            container.appendChild(btn);
        });
    }

    const shelfIds = Object.keys(gameState.shelves).filter(id => gameState.shelves[id].count > 0);
    if (shelfIds.length > 0) {
        const invBox = document.createElement('div');
        invBox.className = 'px-box info-card';
        invBox.innerHTML = `<div style="font-weight:700; margin-bottom:6px; color:#5eead4;">🗄 На полках аптеки:</div>`;
        shelfIds.forEach(id => {
            const drug = DRUGS_DB.find(d => d.id === id);
            const item = gameState.shelves[id];
            invBox.innerHTML += `
                <div style="font-size:13px; padding:4px 0; border-bottom:1px dashed #334155;">
                    • <b>${drug.name}</b> — ${item.count} пач. <span style="color:var(--text-muted);">(${drug.group})</span>
                </div>
            `;
        });
        container.appendChild(invBox);
    }
}

function openSortModal(box, drug) {
    haptic('light');
    const modal = document.getElementById('modalOverlay');
    const content = document.getElementById('modalContent');

    content.innerHTML = `
        <div style="font-weight:700; font-size:17px;">Куда положить препарат?</div>
        <div style="font-size:14px; color:#5eead4; font-weight:700;">${drug.name}</div>
        <div style="font-size:12px; color:var(--text-muted); margin-bottom:6px;">${box.form} • ${box.count} пач.</div>
    `;

    SHELF_GROUPS.forEach(grp => {
        const btn = document.createElement('button');
        btn.className = 'px-btn white';
        btn.style.fontSize = '14px';
        btn.textContent = grp;
        btn.onclick = () => {
            if (grp === drug.group) {
                gameState.boxes = gameState.boxes.filter(b => b.uid !== box.uid);
                if (!gameState.shelves[drug.id]) {
                    gameState.shelves[drug.id] = { count: 0, forms: [] };
                }
                gameState.shelves[drug.id].count += box.count;
                if (!gameState.shelves[drug.id].forms.includes(box.form)) {
                    gameState.shelves[drug.id].forms.push(box.form);
                }
                haptic('success');
                modal.classList.remove('active');
                updateHeader();
                saveGame();
                renderSort();
                showToast(`Верно! Полка: «${grp}»`);
            } else {
                haptic('error');
                btn.classList.remove('white');
                btn.classList.add('red');
                btn.textContent = `❌ Неверно: ${grp}`;
                showToast('Не та полка! Подумай, к какой группе относится препарат.');
            }
        };
        content.appendChild(btn);
    });

    const closeBtn = document.createElement('button');
    closeBtn.className = 'px-btn';
    closeBtn.style.marginTop = '6px';
    closeBtn.textContent = 'Отмена';
    closeBtn.onclick = () => modal.classList.remove('active');
    content.appendChild(closeBtn);

    modal.classList.add('active');
}
const GREETINGS = [
    "Здравствуйте! Подскажите, пожалуйста, что взять:",
    "Добрый день! Врач сказал срочно подобрать средство:",
    "Приветствую! Помогите выбрать препарат, ситуация такая:",
    "Здравствуйте! Нужна консультация фармацевта:",
    "Доброй ночи! Дежурная аптека выручает, подскажите средство:"
];

const VISITOR_ICONS = ["🧑", "👩", "🧔", "👵", "👱‍♂️", "👩‍🦱", "🧓", "👨‍⚕️"];

function generateCustomer() {
    const availableDrugIds = Object.keys(gameState.shelves).filter(id => gameState.shelves[id].count > 0);
    if (availableDrugIds.length === 0) {
        currentCustomer = null;
        return;
    }

    const targetId = availableDrugIds[Math.floor(Math.random() * availableDrugIds.length)];
    const targetDrug = DRUGS_DB.find(d => d.id === targetId);

    const symptomsList = targetDrug.indications.split(',').map(s => s.trim()).filter(Boolean);
    const chosenSymptom = symptomsList[Math.floor(Math.random() * symptomsList.length)];

    const matchingDrugs = availableDrugIds
        .map(id => DRUGS_DB.find(d => d.id === id))
        .filter(d => d.indications.toLowerCase().includes(chosenSymptom.toLowerCase()));

    let chosenRestriction = null;
    if (Math.random() < 0.55) {
        const allContras = new Set();
        DRUGS_DB.forEach(d => d.contraindications.forEach(c => allContras.add(c)));
        const safeContrasForTarget = [...allContras].filter(c => !targetDrug.contraindications.includes(c));
        if (safeContrasForTarget.length > 0) {
            chosenRestriction = safeContrasForTarget[Math.floor(Math.random() * safeContrasForTarget.length)];
        }
    }

    const validIds = matchingDrugs
        .filter(d => !chosenRestriction || !d.contraindications.includes(chosenRestriction))
        .map(d => d.id);

    const greeting = GREETINGS[Math.floor(Math.random() * GREETINGS.length)];
    const addGroupHint = Math.random() < 0.35 ? ` Желательно из группы «${targetDrug.group}».` : '';
    const icon = VISITOR_ICONS[Math.floor(Math.random() * VISITOR_ICONS.length)];

    currentCustomer = {
        icon: icon,
        text: `${greeting} беспокоит ${chosenSymptom}.${addGroupHint}`,
        restriction: chosenRestriction,
        validIds: validIds.length > 0 ? validIds : [targetDrug.id]
    };
}

function renderCashier() {
    const container = document.getElementById('cashierContainer');
    container.innerHTML = '';

    const availableDrugIds = Object.keys(gameState.shelves).filter(id => gameState.shelves[id].count > 0);

    if (availableDrugIds.length === 0) {
        container.innerHTML = `
            <div class="px-box info-card" style="text-align:center;">
                <div style="font-size:34px; margin-bottom:8px;">🏪</div>
                <b>Полки аптеки пусты!</b><br>
                <span style="color:var(--text-muted); font-size:13px;">
                    Закупи препараты во вкладке «Закупка» и разложи их по полкам.
                </span>
            </div>
        `;
        return;
    }

    if (!currentCustomer || !currentCustomer.validIds.some(id => availableDrugIds.includes(id))) {
        generateCustomer();
    }

    const stage = document.createElement('div');
    stage.className = 'pharmacist-stage';
    stage.innerHTML = `
        <div class="speech-bubble">
            <div style="font-weight:700; color:#5eead4; margin-bottom:4px;">🗣 Посетитель в окошке:</div>
            <div>«${currentCustomer.text}»</div>
            ${currentCustomer.restriction ? `<div class="warning-tag">⚠️ Противопоказание: ${currentCustomer.restriction}</div>` : ''}
        </div>
        <div class="avatar-frame" style="margin-top:14px;">
            ${currentCustomer.icon}
        </div>
    `;
    container.appendChild(stage);

    container.innerHTML += `
        <div style="font-weight:700; font-size:14px; text-align:center; color:#e2e8f0;">
            Выбери подходящий препарат со склада:
        </div>
    `;

    availableDrugIds.forEach(id => {
        const drug = DRUGS_DB.find(d => d.id === id);
        const stock = gameState.shelves[id];
        const btn = document.createElement('button');
        btn.className = 'strip-btn';
        btn.innerHTML = `
            <div class="strip-icon green">+</div>
            <div class="strip-content">
                <div class="strip-title">${drug.name}</div>
                <div class="strip-sub">${drug.group} • В наличии: ${stock.count} пач.</div>
            </div>
        `;
        btn.onclick = () => handleCashierDrugSelect(drug);
        container.appendChild(btn);
    });
}

function handleCashierDrugSelect(selectedDrug) {
    const hasContra = currentCustomer.restriction &&
        selectedDrug.contraindications.includes(currentCustomer.restriction);

    const isRightDrug = currentCustomer.validIds.includes(selectedDrug.id) && !hasContra;

    if (!isRightDrug) {
        haptic('error');
        if (hasContra) {
            showToast(`❌ Нельзя! Противопоказание: ${currentCustomer.restriction}!`);
        } else {
            showToast('❌ Не подходит под этот запрос. Попробуй другой препарат!');
        }
        return;
    }

    haptic('medium');
    openFormCheckModal(selectedDrug);
}

function openFormCheckModal(drug) {
    const modal = document.getElementById('modalOverlay');
    const content = document.getElementById('modalContent');

    const correctForm = drug.forms[Math.floor(Math.random() * drug.forms.length)];
    const options = [
        { text: correctForm, isCorrect: true },
        ...drug.fakeForms.slice(0, 3).map(f => ({ text: f, isCorrect: false }))
    ].sort(() => Math.random() - 0.5);

    content.innerHTML = `
        <div style="font-weight:700; font-size:17px; color:#10b981;">✅ Верный препарат!</div>
        <div style="font-size:14px;">В какой форме выпуска существует <b>${drug.name}</b>?</div>
    `;

    options.forEach(opt => {
        const btn = document.createElement('button');
        btn.className = 'px-btn white';
        btn.style.fontSize = '13px';
        btn.textContent = opt.text;
        btn.onclick = () => {
            if (opt.isCorrect) {
                gameState.shelves[drug.id].count -= 1;
                gameState.money += drug.sellPrice;

                haptic('success');

                modal.classList.remove('active');
                updateHeader();
                saveGame();
                showToast(`🎉 Отпущено! (+${drug.sellPrice} $)`);

                generateCustomer();
                renderCashier();
            } else {
                haptic('error');
                btn.classList.remove('white');
                btn.classList.add('red');
                btn.textContent = `❌ Нет такой формы: ${opt.text}`;
                showToast('Неверная форма выпуска! Попробуй ещё раз.');
            }
        };
        content.appendChild(btn);
    });

    modal.classList.add('active');
}

loadGame();
