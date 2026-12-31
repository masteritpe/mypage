// ==========================================
// === 공통 유틸, IndexedDB, 잠금모드, 백업/복원 ===
// ==========================================

// === 1. 네트워크 상태 감지 ===
function updateNetworkStatus() {
    if (!navigator.onLine) {
        document.body.classList.add('offline-mode');
    } else {
        document.body.classList.remove('offline-mode');
    }
}
window.addEventListener('online', updateNetworkStatus);
window.addEventListener('offline', updateNetworkStatus);

// === 2. 비동기 스크립트 폴백 로더 (안전한 createElement 방식) ===
function loadScriptSafely(cdnUrl, localUrl) {
    return new Promise((resolve) => {
        const script = document.createElement('script');
        script.src = cdnUrl;
        script.onload = () => resolve(true);
        script.onerror = () => {
            console.warn(`CDN 로드 실패: ${cdnUrl}, 로컬 폴백 시도: ${localUrl}`);
            const fallbackScript = document.createElement('script');
            fallbackScript.src = localUrl;
            fallbackScript.onload = () => resolve(true);
            fallbackScript.onerror = () => {
                console.error(`스크립트 최종 로드 실패: ${localUrl}`);
                resolve(false);
            };
            document.head.appendChild(fallbackScript);
        };
        document.head.appendChild(script);
    });
}

// === 3. 필수 스크립트 비동기 순차 로드 및 앱 초기화 트리거 ===
async function initializeAppDependencies() {
    updateNetworkStatus();

    const scriptsToLoad = [
        { cdn: 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js', local: '../nexus/exceljs.min.js' }
    ];

    for (const lib of scriptsToLoad) {
        await loadScriptSafely(lib.cdn, lib.local);
    }

    if (typeof ExcelJS === 'undefined') {
        showToast('필수 라이브러리(ExcelJS) 로드에 실패하여 엑셀 기능이 제한됩니다.');
    }

    if (typeof initializeAppLogic === 'function') {
        await initializeAppLogic();
    }

    // 모든 리스트 조회 화면에 상·하단 스크롤 및 컬럼 너비 조절 일괄 적용
    enhanceAllListTables();
    setTimeout(enhanceAllListTables, 180);

    document.addEventListener('click', (e) => {
        if (e.target.closest('.nav-item') || e.target.closest('.sub-tab')) {
            setTimeout(enhanceAllListTables, 80);
        }
    });

    window.addEventListener('resize', () => {
        syncTopScrollWidth();
    });

    if (typeof MutationObserver !== 'undefined') {
        const lockObserver = new MutationObserver(() => {
            document.querySelectorAll('table.universal-resizable-table').forEach(t => recalcUniversalTableWidth(t));
            syncTopScrollWidth();
        });
        lockObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
}

// === 사이드바 토글 함수 ===
function toggleSidebar() {
    const sidebar = document.querySelector('.sidebar');
    if (!sidebar) return;
    sidebar.classList.toggle('collapsed');
    setTimeout(syncTopScrollWidth, 310);
}

// === 페이지 이동 시 자동 저장 후 이동 ===
async function navigateToPage(targetUrl) {
    try {
        await forceSaveAll(false);
    } catch (e) {
        console.warn('페이지 이동 전 저장 중 오류:', e);
    }
    window.location.href = targetUrl;
}

// === 잠금 모드 ===
let isLocked = true;

function applyLockState() {
    const btn = document.getElementById('btn-lock');
    if (!btn) return;

    if (isLocked) {
        document.body.classList.add('locked-mode');
        btn.innerHTML = '<i class="fas fa-lock"></i> 입력 활성';
        btn.style.backgroundColor = '#fef2f2';
        btn.style.color = '#dc2626';
        btn.style.borderColor = '#fecaca';
    } else {
        document.body.classList.remove('locked-mode');
        btn.innerHTML = '<i class="fas fa-lock-open"></i> 입력 제한';
        btn.style.backgroundColor = '';
        btn.style.color = 'var(--accent)';
        btn.style.borderColor = 'var(--accent)';
    }

    document.querySelectorAll('.editable-cell').forEach(cell => {
        cell.contentEditable = isLocked ? "false" : "true";
    });

    document.querySelectorAll('.data-table-wrapper input, .data-table-wrapper select').forEach(inp => {
        inp.disabled = isLocked;
    });

    if (typeof applyPassStyle === 'function') {
        document.querySelectorAll('#schedule-tbody tr').forEach(tr => applyPassStyle(tr));
    }
}

function toggleLock() {
    isLocked = !isLocked;
    applyLockState();
    showToast(isLocked ? '잠금 모드로 전환되었습니다. (조회만 가능)' : '입력 활성 모드로 전환되었습니다.');
}

// === 공통 기본 16개 정보보호시스템 목록 ===
const FIXED_16_SYSTEMS = [
    ['1', '방화벽(FW)', '네트워크 보안', 'A사', '홍길동', 'Linux'],
    ['2', '웹방화벽(WAF)', '웹 보안', 'B사', '김철수', 'CentOS'],
    ['3', '침입방지시스템(IPS)', '네트워크 보안', 'A사', '홍길동', 'Linux'],
    ['4', '네트워크접근제어(NAC)', '내부망 보안', 'C사', '이영희', 'Windows'],
    ['5', '서버보안(OS)', '서버 보안', 'D사', '박보안', 'Unix'],
    ['6', 'DB암호화', 'DB 보안', 'E사', '최데이터', 'Linux'],
    ['7', '개인정보검색(DLP)', '정보 유출 방지', 'F사', '정개인', 'Windows'],
    ['8', '스팸차단시스템', '메일 보안', 'G사', '강메일', 'Linux'],
    ['9', 'VPN장비', '원격 접속 보안', 'A사', '홍길동', 'Linux'],
    ['10', '보안스위치', '네트워크 보안', 'H사', '조스위치', 'Linux'],
    ['11', '엔드포인트보안(EDR)', '단말 보안', 'I사', '윤단말', 'Windows'],
    ['12', '망연계시스템', '내외부 망연계', 'J사', '장망연계', 'Linux'],
    ['13', '보안USB관리', '매체 제어', 'K사', '임유에스비', 'Windows'],
    ['14', '통합로그관리(SIEM)', '로그 분석', 'L사', '오로그', 'Linux'],
    ['15', '지능형위협대응(APT)', '위협 방어', 'M사', '신위협', 'Linux'],
    ['16', '무선랜보안(WIPS)', '무선 보안', 'N사', '백무선', 'Linux']
];

// === 문자열 / 셀 유틸리티 ===
const stripHTML = (str) => {
    let s = String(str).replace(/<[^>]+>/g, '');
    s = s.replace(/\u00A0/ig, ' ')
         .replace(/ /ig, ' ')
         .replace(/&/ig, '&')
         .replace(/</ig, '<')
         .replace(/>/ig, '>')
         .replace(/[\u200B-\u200D\uFEFF]/g, '');
    return s.replace(/\s+/g, ' ').trim();
};

function getPlainTextFromCell(td) {
    if (!td) return '';
    return td.innerText.replace(/\r\n/g, '\n').trim();
}

function escapeHtmlText(str) {
    return String(str || '')
        .replace(/&/g, '&')
        .replace(/</g, '<')
        .replace(/>/g, '>');
}

function arrayBufferToBase64(buffer) {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) { binary += String.fromCharCode(bytes[i]); }
    return window.btoa(binary);
}

function base64ToArrayBuffer(base64) {
    const binary_string = window.atob(base64);
    const len = binary_string.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) { bytes[i] = binary_string.charCodeAt(i); }
    return bytes.buffer;
}

function showToast(msg) {
    const t = document.getElementById('toast');
    const msgEl = document.getElementById('toast-msg');
    if (!t || !msgEl) return;
    msgEl.textContent = msg;
    t.style.opacity = '1'; t.style.bottom = '30px';
    setTimeout(() => { t.style.opacity = '0'; t.style.bottom = '-50px'; }, 1000);
}

function getCellValue(cell) {
    if (!cell || cell.value === null || cell.value === undefined) return '';
    let val = cell.value;
    if (typeof val === 'object') {
        if (val.richText) return String(val.richText.map(rt => rt.text).join('')).trim();
        if (val.result !== undefined) return String(val.result);
        if (val instanceof Date) {
            if (val.getFullYear() <= 1900) {
                const h = val.getHours(); const m = val.getMinutes();
                return `${h}시${m > 0 ? ' ' + m + '분' : ''}`;
            }
            const mo = val.getMonth() + 1; const d = val.getDate();
            return `${String(mo).padStart(2, '0')}월 ${String(d).padStart(2, '0')}일`;
        }
        if (val.text) return String(val.text);
        return String(val);
    }
    return String(val).trim();
}

function getCellValueHTML(cell) {
    if (!cell || cell.value === null || cell.value === undefined) return '';
    const isStrike = cell.font && cell.font.strike;
    let val = cell.value;
    if (typeof val === 'object') {
        if (val.richText) {
            return val.richText.map(rt => {
                let text = String(rt.text).replace(/&/g, "&").replace(/</g, "<").replace(/>/g, ">");
                if ((rt.font && rt.font.strike) || isStrike) return `<s>${text}</s>`;
                return text;
            }).join('');
        }
        if (val.result !== undefined) {
            let res = String(val.result).replace(/&/g, "&").replace(/</g, "<").replace(/>/g, ">");
            return isStrike ? `<s>${res}</s>` : res;
        }
        if (val instanceof Date) {
            let dStr = '';
            if (val.getFullYear() <= 1900) {
                const h = val.getHours(); const m = val.getMinutes();
                dStr = `${h}시${m > 0 ? ' ' + m + '분' : ''}`;
            } else {
                const mo = val.getMonth() + 1; const d = val.getDate();
                dStr = `${String(mo).padStart(2, '0')}월 ${String(d).padStart(2, '0')}일`;
            }
            return isStrike ? `<s>${dStr}</s>` : dStr;
        }
        if (val.text) {
            let tStr = String(val.text).replace(/&/g, "&").replace(/</g, "<").replace(/>/g, ">");
            return isStrike ? `<s>${tStr}</s>` : tStr;
        }
    }
    let txt = String(val).trim().replace(/&/g, "&").replace(/</g, "<").replace(/>/g, ">");
    return isStrike ? `<s>${txt}</s>` : txt;
}

function findHeaderColAndRow(ws) {
    for (let r = 1; r <= 10; r++) {
        for (let c = 1; c <= 5; c++) {
            const val1 = String(getCellValue(ws.getRow(r).getCell(c))).replace(/\s+/g, '');
            const val2 = String(getCellValue(ws.getRow(r).getCell(c + 1))).replace(/\s+/g, '');
            const val3 = String(getCellValue(ws.getRow(r).getCell(c + 2))).replace(/\s+/g, '');
            if ((val1.includes('번호') || val1.includes('No.')) && (val2.includes('세부내역') || val2.includes('발견월') || val2.includes('안건번호') || val2.includes('정보보호') || val3.includes('세부내역'))) {
                return { row: r, col: c };
            }
        }
    }
    return { row: -1, col: -1 };
}

function getActualStartRow(ws, startRow, startCol, headerKeywords) {
    let r = startRow;
    while (r <= 20) {
        let rowStr = '';
        let matchKeyword = false;
        for (let i = 0; i < 6; i++) {
            const cellVal = String(getCellValue(ws.getRow(r).getCell(startCol + i))).replace(/\s+/g, '');
            rowStr += cellVal;
            if (cellVal && headerKeywords.includes(cellVal)) matchKeyword = true;
        }
        if (rowStr === '' || matchKeyword) r++;
        else break;
    }
    return r;
}

function getLocalDateStr(sep = '') {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}${sep}${m}${sep}${d}`;
}

// === 공통 리스트 테이블: 상·하단 스크롤 동기화 & 컬럼 너비 드래그 조절 ===
const CUSTOM_RESIZER_TABLE_IDS = new Set([
    'cce-create-table',
    'cce-agg-table',
    'vuln-create-table'
]);

const universalScrollBindings = [];
const universalObservedTables = new WeakSet();
const universalObservedTheads = new WeakSet();

function syncTopScrollWidth() {
    const pairs = [
        ['vuln-create-top-scroll-content', 'vuln-create-table'],
        ['monthly-top-scroll-content', 'monthly-table'],
        ['monthly-check-top-scroll-content', 'monthly-check-table'],
        ['vuln-summary-top-scroll-content', 'vuln-summary-table'],
        ['data-gather-top-scroll-content', 'data-gather-table'],
        ['cce-create-top-scroll-content', 'cce-create-table'],
        ['cce-agg-top-scroll-content', 'cce-agg-table'],
        ['cce-diff-top-scroll-content', 'cce-diff-table']
    ];
    pairs.forEach(([contentId, tableId]) => {
        const contentEl = document.getElementById(contentId);
        const tableEl = document.getElementById(tableId);
        if (tableEl && contentEl) {
            const w = Math.max(tableEl.offsetWidth, tableEl.scrollWidth);
            if (w > 0) contentEl.style.width = w + 'px';
        }
    });

    // 모든 자동/수동 상단 스크롤바 너비 동기화
    universalScrollBindings.forEach(({ topScroll, contentEl, wrapper, table }) => {
        if (!table || !wrapper || !contentEl) return;
        const w = Math.max(table.offsetWidth, table.scrollWidth, wrapper.scrollWidth);
        if (w > 0) {
            contentEl.style.width = w + 'px';
        }
        if (topScroll && topScroll.scrollLeft !== wrapper.scrollLeft) {
            topScroll.scrollLeft = wrapper.scrollLeft;
        }
    });
}

function linkScrollPair(topScroll, wrapper, table) {
    if (!topScroll || !wrapper || !table) return;
    let contentEl = topScroll.firstElementChild;
    if (!contentEl) {
        contentEl = document.createElement('div');
        contentEl.style.height = '1px';
        topScroll.appendChild(contentEl);
    }

    if (topScroll.dataset.scrollBound !== 'true') {
        topScroll.dataset.scrollBound = 'true';
        let syncingFromTop = false;
        let syncingFromBottom = false;

        topScroll.addEventListener('scroll', () => {
            if (syncingFromBottom) return;
            syncingFromTop = true;
            wrapper.scrollLeft = topScroll.scrollLeft;
            requestAnimationFrame(() => { syncingFromTop = false; });
        });

        wrapper.addEventListener('scroll', () => {
            if (syncingFromTop) return;
            syncingFromBottom = true;
            topScroll.scrollLeft = wrapper.scrollLeft;
            requestAnimationFrame(() => { syncingFromBottom = false; });
        });

        universalScrollBindings.push({ topScroll, contentEl, wrapper, table });
    }

    if (typeof ResizeObserver !== 'undefined' && !universalObservedTables.has(table)) {
        universalObservedTables.add(table);
        const ro = new ResizeObserver(() => {
            syncTopScrollWidth();
        });
        ro.observe(table);
        ro.observe(wrapper);
    }

    const w = Math.max(table.offsetWidth, table.scrollWidth, wrapper.scrollWidth);
    if (w > 0) contentEl.style.width = w + 'px';
}

function bindTopScrollSync(topScrollId, wrapperId, tableId) {
    const topScroll = document.getElementById(topScrollId);
    const tableWrapper = document.getElementById(wrapperId);
    const tableEl = document.getElementById(tableId);
    if (topScroll && tableWrapper && tableEl) {
        linkScrollPair(topScroll, tableWrapper, tableEl);
    }
}

function ensureTopScrollbarForTable(table) {
    if (!table || table.closest('.modal-content')) return;
    const wrapper = table.closest('.data-table-wrapper, .table-wrapper');
    if (!wrapper) return;

    // 하단 가로 스크롤 항상 사용 가능하도록 보장
    wrapper.style.overflowX = 'auto';

    let topScroll = wrapper.previousElementSibling;
    if (!topScroll || !topScroll.classList.contains('top-scrollbar-wrapper')) {
        topScroll = document.createElement('div');
        topScroll.className = 'top-scrollbar-wrapper no-print auto-top-scroll';
        topScroll.innerHTML = '<div class="top-scrollbar-content" style="height: 1px;"></div>';
        wrapper.parentNode.insertBefore(topScroll, wrapper);
    }

    linkScrollPair(topScroll, wrapper, table);
}

function getSavedUniversalColWidths(tableId) {
    if (!tableId) return {};
    try {
        const raw = localStorage.getItem('universal_col_widths_' + tableId);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch {
        return {};
    }
}

function saveUniversalColWidths(tableId, widthsMap) {
    if (!tableId) return;
    try {
        localStorage.setItem('universal_col_widths_' + tableId, JSON.stringify(widthsMap));
    } catch {}
}

// 다중 헤더(rowspan/colspan) 포함 리프 컬럼 매핑 계산
function buildTableLeafColumnMap(thead) {
    const rows = Array.from(thead.querySelectorAll('tr'));
    if (rows.length === 0) return { colCount: 0, leafCells: [] };

    const grid = [];
    let maxCols = 0;

    rows.forEach((tr, rIdx) => {
        if (!grid[rIdx]) grid[rIdx] = [];
        let cIdx = 0;
        Array.from(tr.cells).forEach(cell => {
            while (grid[rIdx][cIdx]) cIdx++;
            const rowSpan = Math.max(1, parseInt(cell.getAttribute('rowspan') || '1', 10));
            const colSpan = Math.max(1, parseInt(cell.getAttribute('colspan') || '1', 10));

            for (let r = 0; r < rowSpan; r++) {
                if (!grid[rIdx + r]) grid[rIdx + r] = [];
                for (let c = 0; c < colSpan; c++) {
                    grid[rIdx + r][cIdx + c] = { cell, colStart: cIdx, colSpan, rowSpan };
                }
            }
            cIdx += colSpan;
            if (cIdx > maxCols) maxCols = cIdx;
        });
    });

    const leafCells = new Array(maxCols).fill(null);
    for (let c = 0; c < maxCols; c++) {
        // 해당 열에서 colspan === 1인 가장 아래쪽 헤더 셀을 리프 헤더로 선택
        for (let r = rows.length - 1; r >= 0; r--) {
            const slot = grid[r] && grid[r][c];
            if (slot && slot.colSpan === 1) {
                leafCells[c] = slot.cell;
                break;
            }
        }
    }

    return { colCount: maxCols, leafCells };
}

function recalcUniversalTableWidth(table) {
    if (!table || !table.classList.contains('universal-resizable-table')) return;
    const colgroup = table.querySelector('colgroup.universal-colgroup');
    if (!colgroup) return;

    const cols = Array.from(colgroup.children);
    const thead = table.querySelector('thead');
    const { leafCells } = thead ? buildTableLeafColumnMap(thead) : { leafCells: [] };

    let total = 0;
    cols.forEach((col, idx) => {
        const leafTh = leafCells[idx];
        if (leafTh && window.getComputedStyle(leafTh).display === 'none') {
            col.style.display = 'none';
            col.style.width = '0px';
            return;
        }
        col.style.display = '';
        const w = parseFloat(col.dataset.colWidth) || parseFloat(col.style.width) || 100;
        col.style.width = `${Math.round(w)}px`;
        total += w;
    });

    if (total > 0) {
        table.style.width = `${Math.round(total)}px`;
    }
    syncTopScrollWidth();
}

function initUniversalColResizer(table, forceReinit = false) {
    if (!table || table.closest('.modal-content')) return;
    if (table.id && CUSTOM_RESIZER_TABLE_IDS.has(table.id)) return;

    const thead = table.querySelector('thead');
    if (!thead) return;

    // 동적 헤더 변경 감지 (한 번만 등록)
    if (typeof MutationObserver !== 'undefined' && !universalObservedTheads.has(thead)) {
        universalObservedTheads.add(thead);
        let reinitTimer = null;
        const mo = new MutationObserver((mutations) => {
            const relevant = mutations.some(m => {
                const nodes = [...Array.from(m.addedNodes), ...Array.from(m.removedNodes)];
                return nodes.some(n =>
                    n.nodeType === 1 &&
                    !n.classList.contains('cce-col-resizer') &&
                    !n.classList.contains('universal-colgroup')
                );
            });
            if (!relevant) return;
            clearTimeout(reinitTimer);
            reinitTimer = setTimeout(() => {
                initUniversalColResizer(table, true);
                syncTopScrollWidth();
            }, 60);
        });
        mo.observe(thead, { childList: true, subtree: true });
    }

    // 비활성 탭(숨겨진 상태)에서는 폭이 0이므로 보일 때 초기화
    if (table.offsetParent === null || table.offsetWidth === 0) return;

    const { colCount, leafCells } = buildTableLeafColumnMap(thead);
    if (colCount === 0) return;

    if (!forceReinit && table.dataset.universalResizerCols === String(colCount) && table.querySelector('colgroup.universal-colgroup')) {
        recalcUniversalTableWidth(table);
        return;
    }

    // 기존 colgroup 제거 후 자연 폭 측정
    const existingColgroup = table.querySelector('colgroup.universal-colgroup');
    if (existingColgroup) existingColgroup.remove();
    table.classList.remove('universal-resizable-table');
    table.style.width = '';

    const savedWidths = getSavedUniversalColWidths(table.id);
    const measuredWidths = leafCells.map((th, idx) => {
        if (!th) return 100;
        const rectW = th.getBoundingClientRect().width;
        const styleMin = parseFloat(th.style.minWidth) || 0;
        const styleW = (th.style.width && !th.style.width.includes('%')) ? parseFloat(th.style.width) : 0;
        const natural = Math.max(44, Math.round(rectW || styleW || styleMin || 100));
        th.dataset.defaultColWidth = String(natural);
        const saved = parseInt(savedWidths[idx], 10);
        return (saved && saved >= 44) ? saved : natural;
    });

    const colgroup = document.createElement('colgroup');
    colgroup.className = 'universal-colgroup';
    measuredWidths.forEach((w) => {
        const col = document.createElement('col');
        col.dataset.colWidth = String(w);
        col.style.width = `${w}px`;
        colgroup.appendChild(col);
    });
    table.insertBefore(colgroup, table.firstChild);
    table.classList.add('universal-resizable-table');
    table.dataset.universalResizerCols = String(colCount);

    // 각 리프 th에 드래그 핸들 부착
    leafCells.forEach((th, colIdx) => {
        if (!th) return;
        const oldResizer = th.querySelector('.cce-col-resizer');
        if (oldResizer) oldResizer.remove();

        const resizer = document.createElement('div');
        resizer.className = 'cce-col-resizer no-print';
        resizer.title = '드래그하여 컬럼 너비 조절 (더블클릭 시 기본 너비 복원)';
        th.appendChild(resizer);

        resizer.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
        });

        resizer.addEventListener('dblclick', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const defW = parseInt(th.dataset.defaultColWidth, 10) || 100;
            const col = colgroup.children[colIdx];
            if (col) {
                col.dataset.colWidth = String(defW);
                col.style.width = `${defW}px`;
                recalcUniversalTableWidth(table);
                const widths = getSavedUniversalColWidths(table.id);
                delete widths[colIdx];
                saveUniversalColWidths(table.id, widths);
            }
        });

        resizer.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const col = colgroup.children[colIdx];
            if (!col) return;

            const startX = e.clientX;
            const rectW = th.getBoundingClientRect().width;
            const startWidth = rectW > 0 ? rectW : (parseFloat(col.dataset.colWidth) || 100);
            resizer.classList.add('resizing');
            document.body.style.cursor = 'col-resize';
            document.body.style.userSelect = 'none';

            const onMouseMove = (moveEvent) => {
                const newWidth = Math.max(44, Math.round(startWidth + (moveEvent.clientX - startX)));
                col.dataset.colWidth = String(newWidth);
                col.style.width = `${newWidth}px`;
                recalcUniversalTableWidth(table);
            };

            const onMouseUp = () => {
                resizer.classList.remove('resizing');
                document.body.style.cursor = '';
                document.body.style.userSelect = '';
                document.removeEventListener('mousemove', onMouseMove);
                document.removeEventListener('mouseup', onMouseUp);

                const widths = getSavedUniversalColWidths(table.id);
                widths[colIdx] = parseInt(col.dataset.colWidth, 10) || Math.round(startWidth);
                saveUniversalColWidths(table.id, widths);
            };

            document.addEventListener('mousemove', onMouseMove);
            document.addEventListener('mouseup', onMouseUp);
        });
    });

    recalcUniversalTableWidth(table);
}

function enhanceAllListTables() {
    document.querySelectorAll('table.data-table').forEach((table) => {
        if (table.closest('.modal-content')) return;
        ensureTopScrollbarForTable(table);
        initUniversalColResizer(table, false);
    });
    syncTopScrollWidth();
}

// === IndexedDB 초기화 및 공통 함수 ===
const DB_NAME = 'SecManageDB';
const DB_VERSION = 1;
let db;

function initDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onerror = (e) => reject(e);
        request.onsuccess = (e) => { db = e.target.result; resolve(); };
        request.onupgradeneeded = (e) => {
            const database = e.target.result;
            if (!database.objectStoreNames.contains('tables')) database.createObjectStore('tables', { keyPath: 'id' });
            if (!database.objectStoreNames.contains('schedules')) database.createObjectStore('schedules', { keyPath: 'sheetName' });
        };
    });
}

function saveToDB(storeName, data) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        store.put(data);
        tx.oncomplete = () => resolve();
        tx.onerror = (e) => reject(e);
    });
}

function getFromDB(storeName, id) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.get(id);
        request.onsuccess = () => resolve(request.result);
        request.onerror = (e) => reject(e);
    });
}

function getAllFromDB(storeName) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = (e) => reject(e);
    });
}

// === 페이지별 저장 핸들러 레지스트리 ===
const pageSaveHandlers = [];

function registerSaveHandler(fn) {
    if (typeof fn === 'function' && !pageSaveHandlers.includes(fn)) {
        pageSaveHandlers.push(fn);
    }
}

async function forceSaveAll(notify = true) {
    for (const handler of pageSaveHandlers) {
        await handler();
    }
    if (notify) showToast('모든 데이터가 브라우저(로컬)에 저장되었습니다.');
}

// === 전체 DB 백업 / 복원 (모든 페이지 데이터 통합) ===
async function exportDatabaseBackup() {
    await forceSaveAll(false);
    const backup = {
        exportDate: new Date().toISOString(),
        tables: await getAllFromDB('tables'),
        schedules: await getAllFromDB('schedules')
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `SecurityManage_Backup_${getLocalDateStr('-')}.json`;
    a.click();
}

async function importDatabaseBackup(event) {
    const file = event.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const data = JSON.parse(e.target.result);
            if (data.tables) for (const t of data.tables) await saveToDB('tables', t);
            if (data.schedules) for (const s of data.schedules) await saveToDB('schedules', s);
            showToast('데이터가 성공적으로 복원되었습니다.');
            setTimeout(() => location.reload(), 1000);
        } catch (err) {
            alert('유효하지 않은 백업 파일입니다.');
        }
    };
    reader.readAsText(file);
    event.target.value = '';
}

// === 공통 데이터 초기화 ===
async function clearData(type) {
    const confirmMsg = '정말로 해당 데이터를 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다.';
    if (!confirm(confirmMsg)) return;

    if (type === 'request' && document.getElementById('request-tbody')) {
        const tx = db.transaction('tables', 'readwrite');
        tx.objectStore('tables').delete('request');
        tx.oncomplete = () => {
            document.getElementById('request-tbody').innerHTML = '';
            addRequestRow(); updateRequestStats();
            showToast('이슈 현황 데이터가 완전히 삭제되었습니다.');
        };
    } else if (type === 'ssr' && document.getElementById('ssr-tbody')) {
        const tx = db.transaction('tables', 'readwrite');
        tx.objectStore('tables').delete('ssr_request');
        tx.oncomplete = () => {
            document.getElementById('ssr-tbody').innerHTML = '';
            addSsrRow(); updateSsrStats();
            showToast('SSR 이슈 데이터가 완전히 삭제되었습니다.');
        };
    } else if (type === 'schedule' && document.getElementById('schedule-tbody')) {
        const tx = db.transaction('schedules', 'readwrite');
        tx.objectStore('schedules').clear();
        tx.oncomplete = () => {
            document.getElementById('schedule-tbody').innerHTML = '';
            addScheduleRow(); updateScheduleSummary();
            currentEditingSheetName = '기본일정';
            document.getElementById('schedule-sheet-selector').innerHTML = '<option value="기본일정">기본일정</option>';
            document.getElementById('schedule-file-name').textContent = '';
            document.getElementById('print-subtitle-schedule').textContent = `[기본일정] 보안 시스템 점검 상세 일정`;
            showToast('일정관리 데이터가 완전히 삭제되었습니다.');
        };
    } else if (type === 'vuln_manage' && document.getElementById('vuln-manage-tbody')) {
        const tx = db.transaction('tables', 'readwrite');
        tx.objectStore('tables').delete('vuln_manage');
        tx.oncomplete = () => {
            document.getElementById('vuln-manage-tbody').innerHTML = '';
            addVulnManageRow();
            showToast('취약점 관리 데이터가 완전히 삭제되었습니다.');
        };
    } else if (type === 'mail_format' && document.getElementById('mail-format-tbody')) {
        const tx = db.transaction('tables', 'readwrite');
        tx.objectStore('tables').delete('mail_format');
        tx.oncomplete = () => {
            document.getElementById('mail-format-tbody').innerHTML = '';
            addMailFormatRow();
            updateMailFormatCategoryFilter();
            filterMailFormatTable();
            showToast('메일 포맷 데이터가 완전히 삭제되었습니다.');
        };
    }
}

// === 현재 열려있는 페이지명으로 브라우저 탭 제목(document.title) 갱신 ===
function updatePageTabTitle(targetId) {
    const activePane = targetId
        ? document.getElementById(targetId)
        : document.querySelector('.tab-pane.active');
    const pageTitleEl = activePane ? activePane.querySelector('.page-title') : null;
    const activeNav = document.querySelector('.nav-item.active');
    const pageName = (pageTitleEl ? pageTitleEl.textContent : (activeNav ? activeNav.textContent : '')).trim();
    document.title = pageName || '보안유지보수';
}

// === Ctrl+S 저장 및 붙여넣기 순수 텍스트 처리 ===
document.addEventListener('keydown', function(e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        forceSaveAll();
    }
});

document.addEventListener('paste', function(e) {
    const target = e.target.closest('[contenteditable="true"]');
    if (target) {
        e.preventDefault();
        const text = (e.clipboardData || window.clipboardData).getData('text/plain');
        document.execCommand('insertText', false, text);
    }
});

// === 모달 드래그 닫힘 방지 ===
let modalMouseDownTarget = null;
document.addEventListener('mousedown', (e) => {
    modalMouseDownTarget = e.target;
}, true);
document.addEventListener('click', (e) => {
    if (e.target && e.target.classList && e.target.classList.contains('modal-overlay')) {
        if (modalMouseDownTarget !== e.target) {
            e.stopImmediatePropagation();
            e.preventDefault();
        }
    }
    modalMouseDownTarget = null;
}, true);

// === 문서 로드 시 의존성 로더 실행 ===
document.addEventListener("DOMContentLoaded", () => {
    updatePageTabTitle();
    initializeAppDependencies();
});