const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
if (tg) {
    tg.ready();
    tg.expand();
}

let gameState = {
    money: 1000,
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
    } else {
        tg.HapticFeedback.impactOccurred('light');
    }
}

function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => { el.style.display = 'none'; }, 2600);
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
    localStorage.setItem('pharma_save_v1', raw);

    if (tg && tg.CloudStorage) {
        tg.CloudStorage.setItem('pharma_save_v1', raw, (err, ok) => {
            statusEl.textContent = (!err && ok) ? 'Облако: сохранено ✓' : 'Локально сохранено';
        });
    } else {
        statusEl.textContent = 'Локально сохранено ✓';
    }
}

function loadGame(callback) {
    const statusEl = document.getElementById('syncStatus');
    if (tg && tg.CloudStorage) {
        tg.CloudStorage.getItem('pharma_save_v1', (err, val) => {
            if (!err && val) {
                try { gameState = JSON.parse(val); } catch(e) {}
                statusEl.textContent = 'Облако: загружено ✓';
            } else {
                const local = localStorage.getItem('pharma_save_v1');
                if (local) { try { gameState = JSON.parse(local); } catch(e) {} }
                statusEl.textContent = 'Новая смена';
            }
            updateHeader();
            if (callback) callback();
        });
    } else {
        const local = localStorage.getItem('pharma_save_v1');
        if (local) { try { gameState = JSON.parse(local); } catch(e) {} }
        statusEl.textContent = 'Браузер (тест)';
        updateHeader();
        if (callback) callback();
    }
}

function resetProgress() {
    if (!confirm('Точно сбросить весь прогресс и начать заново с 1000 ₽?')) return;
    gameState = { money: 1000, boxes: [], shelves: {} };
    currentCustomer = null;
    saveGame();
    updateHeader();
    showToast('Прогресс сброшен!');
}

function startGame() {
    haptic('light');
    document.getElementById('bottomNav').classList.add('visible');
    switchTab('shop');
}

function switchTab(tab) {
    haptic('light');
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));

    document.getElementById(`screen-${tab}`).classList.add('active');
    document.getElementById(`nav-${tab}`).classList.add('active');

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
                <b>Тема:</b> Лекарственные средства, влияющие на адренергические синапсы.<br>
                Выбери фармакологическую группу для закупки:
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
            <div class="info-section"><span class="info-label">Фарм. эффекты:</span> ${drug.effects}</div>
            <div class="info-section"><span class="info-label">Применение:</span> ${drug.indications}</div>
            <div class="info-section"><span class="info-label">Побочное действие:</span> ${drug.sideEffects}</div>
            <div class="info-section"><span class="info-label" style="color:#b91c1c;">Противопоказания:</span> ${drug.contraindicationsText}</div>
            <div style="font-weight:700; margin-top:10px; color:#047857;">
                Формы выпуска (запомни их для кассы!) — цена ${drug.pricePerPack} ₽/пач.:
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
                buyBtn.textContent = `+${qty} пач. (${totalCost}₽)`;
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
        showToast('Не хватает монет для закупки!');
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
    showToast(`Закуплено: ${drug.name} (${qty} пач.)! Перейди во вкладку «Полки».`);
}
function renderSort() {
    const container = document.getElementById('sortContainer');
    container.innerHTML = '';

    if (gameState.boxes.length === 0) {
        container.innerHTML = `
            <div class="px-box info-card" style="text-align:center;">
                <div style="font-size:36px; margin-bottom:8px;">📭</div>
                <b>Новых коробок в приёмке нет!</b><br>
                <span style="color:var(--text-muted); font-size:13px;">
                    Закупи препараты во вкладке «Закупка» или перейди на «Кассу», если полки уже заполнены.
                </span>
            </div>
        `;
    } else {
        container.innerHTML += `
            <div class="px-box info-card" style="font-size:13px;">
                Нажми на прибывшую коробку и выбери, на какую фармакологическую полку её поставить:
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
        invBox.innerHTML = `<div style="font-weight:700; margin-bottom:6px;">🗄 Сейчас на полках аптеки:</div>`;
        shelfIds.forEach(id => {
            const drug = DRUGS_DB.find(d => d.id === id);
            const item = gameState.shelves[id];
            invBox.innerHTML += `
                <div style="font-size:13px; padding:4px 0; border-bottom:1px dashed #e2e8f0;">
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
        <div style="font-size:14px; color:var(--primary-dark); font-weight:700;">${drug.name}</div>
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
                showToast(`Верно! Разложено на полку «${grp}»`);
            } else {
                haptic('error');
                btn.classList.remove('white');
                btn.classList.add('red');
                btn.textContent = `❌ Неверно: ${grp}`;
                showToast('Не та полка! Вспомни фармакологическую группу препарата.');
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
function generateCustomer() {
    const availableDrugIds = Object.keys(gameState.shelves).filter(id => gameState.shelves[id].count > 0);
    if (availableDrugIds.length === 0) {
        currentCustomer = null;
        return;
    }

    const possibleScenarios = CUSTOMER_SCENARIOS.filter(sc =>
        sc.validIds.some(vid => availableDrugIds.includes(vid))
    );

    if (possibleScenarios.length > 0) {
        const chosen = possibleScenarios[Math.floor(Math.random() * possibleScenarios.length)];
        currentCustomer = chosen;
    } else {
        const randomId = availableDrugIds[Math.floor(Math.random() * availableDrugIds.length)];
        const drug = DRUGS_DB.find(d => d.id === randomId);
        currentCustomer = {
            text: `Здравствуйте! Мне нужен препарат со следующими показаниями: ${drug.indications.toLowerCase()}`,
            restriction: null,
            validIds: [drug.id]
        };
    }
}

function renderCashier() {
    const container = document.getElementById('cashierContainer');
    container.innerHTML = '';

    const availableDrugIds = Object.keys(gameState.shelves).filter(id => gameState.shelves[id].count > 0);

    if (availableDrugIds.length === 0) {
        container.innerHTML = `
            <div class="px-box info-card" style="text-align:center;">
                <div style="font-size:38px; margin-bottom:8px;">🏪</div>
                <b>Полки аптеки пусты!</b><br>
                <span style="color:var(--text-muted); font-size:13px;">
                    Сначала закупи препараты во вкладке «Закупка» и разложи их во вкладке «Полки», чтобы открыть кассу для покупателей.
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
            <div style="font-weight:700; color:#2563eb; margin-bottom:4px;">🗣 Покупатель у кассы:</div>
            <div>«${currentCustomer.text}»</div>
            ${currentCustomer.restriction ? `<div class="warning-tag">⚠️ Важно: ${currentCustomer.restriction}</div>` : ''}
        </div>
        <div class="avatar-frame" style="margin-top:16px; width:90px; height:90px; font-size:52px;">
            🧑
        </div>
    `;
    container.appendChild(stage);

    container.innerHTML += `
        <div style="font-weight:700; font-size:14px; text-align:center; color:#1e293b;">
            Выбери подходящий препарат со своего склада:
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
            showToast(`❌ Опасно! У этого препарата противопоказание: ${currentCustomer.restriction}!`);
        } else {
            showToast('❌ Неверный препарат для этого запроса. Подумай ещё!');
        }
        return;
    }

    haptic('light');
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
        <div style="font-weight:700; font-size:17px; color:#047857;">✅ Препарат выбран верно!</div>
        <div style="font-size:14px;">Теперь закрепим: <b>в какой форме выпуска существует ${drug.name}?</b></div>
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
                showToast(`🎉 Отлично! Выдано покупателю (+${drug.sellPrice} ₽)`);

                generateCustomer();
                renderCashier();
            } else {
                haptic('error');
                btn.classList.remove('white');
                btn.classList.add('red');
                btn.textContent = `❌ Нет такой формы: ${opt.text}`;
                showToast('Неверная форма выпуска! Вспомни карточку препарата и попробуй ещё раз.');
            }
        };
        content.appendChild(btn);
    });

    modal.classList.add('active');
}

loadGame();
