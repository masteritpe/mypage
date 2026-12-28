// ==========================================
// === CCE 페이지 초기화 및 이벤트 연결 ===
// ==========================================

registerSaveHandler(saveCceCreateData);

// === CCE 테이블 컬럼 드래그 리사이저 (CCE 작성 / CCE 집계 공통) ===
function getSavedCceColWidths(tableId) {
    try {
        const raw = localStorage.getItem('cce_col_widths_' + tableId);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch {
        return {};
    }
}

function saveCceColWidths(tableId, widthsMap) {
    try {
        localStorage.setItem('cce_col_widths_' + tableId, JSON.stringify(widthsMap));
    } catch {}
}

function recalcCceTableWidth(tableId) {
    const table = document.getElementById(tableId);
    if (!table) return;
    const ths = table.querySelectorAll('thead th');
    let total = 0;
    ths.forEach((th) => {
        if (window.getComputedStyle(th).display === 'none') return;
        const w = parseFloat(th.dataset.colWidth) || parseFloat(th.style.width) || parseFloat(th.style.minWidth) || 100;
        total += w;
    });
    if (total > 0) {
        table.style.width = `${Math.round(total)}px`;
    }
    if (typeof syncTopScrollWidth === 'function') {
        syncTopScrollWidth();
    }
}

function initCceColumnResizer(tableId) {
    const table = document.getElementById(tableId);
    if (!table) return;
    const ths = table.querySelectorAll('thead th');
    const savedWidths = getSavedCceColWidths(tableId);

    ths.forEach((th, colIdx) => {
        const defaultW = parseInt(th.style.width, 10) || parseInt(th.style.minWidth, 10) || 100;
        const initW = Math.max(44, parseInt(savedWidths[colIdx], 10) || defaultW);
        th.dataset.colWidth = String(initW);
        th.style.width = `${initW}px`;
        th.style.minWidth = '44px';

        if (th.querySelector('.cce-col-resizer')) return;

        const resizer = document.createElement('div');
        resizer.className = 'cce-col-resizer no-print';
        resizer.title = '드래그하여 컬럼 너비 조절';
        th.appendChild(resizer);

        let startX = 0;
        let startWidth = 0;

        const onMouseMove = (e) => {
            const newWidth = Math.max(44, Math.round(startWidth + (e.clientX - startX)));
            th.dataset.colWidth = String(newWidth);
            th.style.width = `${newWidth}px`;
            recalcCceTableWidth(tableId);
        };

        const onMouseUp = () => {
            resizer.classList.remove('resizing');
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
            document.body.style.cursor = '';
            document.body.style.userSelect = '';

            const widths = getSavedCceColWidths(tableId);
            widths[colIdx] = parseInt(th.dataset.colWidth, 10) || defaultW;
            saveCceColWidths(tableId, widths);
        };

        resizer.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            startX = e.clientX;
            const rectW = th.getBoundingClientRect().width;
            startWidth = rectW > 0 ? rectW : (parseFloat(th.dataset.colWidth) || defaultW);
            resizer.classList.add('resizing');
            document.body.style.cursor = 'col-resize';
            document.body.style.userSelect = 'none';
            document.addEventListener('mousemove', onMouseMove);
            document.addEventListener('mouseup', onMouseUp);
        });
    });

    recalcCceTableWidth(tableId);
}

async function loadCceDataFromDB() {
    let pages = await getAllCcePages();
    if (pages.length === 0) {
        const defaultName = getDefaultCceMonthName();
        const defaultPage = { id: 'cce_page_' + defaultName, pageName: defaultName, rows: [] };
        await saveToDB('tables', defaultPage);
        pages = [defaultPage];
    }

    const initialPage = renderCcePageSelector(pages, pages[pages.length - 1].pageName);
    await loadCcePageFromDB(initialPage);
    applyLockState();
    recalcCceTableWidth('cce-create-table');
}

async function initializeAppLogic() {
    const navItems = document.querySelectorAll('.nav-item');
    const tabPanes = document.querySelectorAll('.tab-pane');

    navItems.forEach(item => {
        item.addEventListener('click', async () => {
            navItems.forEach(nav => nav.classList.remove('active'));
            tabPanes.forEach(pane => pane.classList.remove('active'));
            const targetId = item.getAttribute('data-target');
            item.classList.add('active');
            document.getElementById(targetId).classList.add('active');
            updatePageTabTitle(targetId);

            if (targetId === 'tab-cce-aggregate') {
                await saveCceCreateData();
                await loadCceAggregateData();
                recalcCceTableWidth('cce-agg-table');
            } else if (targetId === 'tab-cce-create') {
                recalcCceTableWidth('cce-create-table');
            }

            setTimeout(syncTopScrollWidth, 50);
        });
    });

    initCceCreate();
    if (typeof initCceDiff === 'function') initCceDiff();
    initCceColumnResizer('cce-create-table');
    initCceColumnResizer('cce-agg-table');
    bindTopScrollSync('cce-create-top-scroll', 'cce-create-table-wrapper', 'cce-create-table');
    bindTopScrollSync('cce-agg-top-scroll', 'cce-agg-table-wrapper', 'cce-agg-table');
    bindTopScrollSync('cce-diff-top-scroll', 'cce-diff-table-wrapper', 'cce-diff-table');

    // 잠금 모드 전환 시 관리 컬럼 표시/숨김에 맞춰 테이블 너비 재계산
    if (typeof MutationObserver !== 'undefined') {
        const bodyObserver = new MutationObserver(() => {
            recalcCceTableWidth('cce-create-table');
            recalcCceTableWidth('cce-agg-table');
        });
        bodyObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }

    await initDB();
    await loadCceBaseSystemOrder();
    if (typeof loadCceConvertMappings === 'function') {
        await loadCceConvertMappings();
    }
    applyAllCceColumnVisibility();
    window.addEventListener('resize', syncTopScrollWidth);
    await loadCceDataFromDB();
    applyLockState();
    recalcCceTableWidth('cce-create-table');
}
