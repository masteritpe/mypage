// ==========================================
// === CCE 변경 (변경전/변경후 엑셀 비교) ===
// ==========================================

const cceDiffState = {
    beforeFile: null,
    afterFile: null,
    beforeData: null,
    afterData: null,
    allDiffs: [],
    filteredDiffs: [],
    activeTypeFilter: 'all',
    comparedAt: ''
};

function initCceDiff() {
    const beforeInput = document.getElementById('excel-upload-cce-diff-before');
    const afterInput = document.getElementById('excel-upload-cce-diff-after');
    if (beforeInput) {
        beforeInput.addEventListener('change', (e) => handleCceDiffFileInput(e, 'before'));
    }
    if (afterInput) {
        afterInput.addEventListener('change', (e) => handleCceDiffFileInput(e, 'after'));
    }

    setupCceDiffDropZone('cce-diff-drop-before', 'before');
    setupCceDiffDropZone('cce-diff-drop-after', 'after');
}

function setupCceDiffDropZone(elementId, side) {
    const zone = document.getElementById(elementId);
    if (!zone) return;

    ['dragenter', 'dragover'].forEach(evtName => {
        zone.addEventListener(evtName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            zone.classList.add('drag-over');
        });
    });

    ['dragleave', 'drop'].forEach(evtName => {
        zone.addEventListener(evtName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            zone.classList.remove('drag-over');
        });
    });

    zone.addEventListener('drop', (e) => {
        const files = e.dataTransfer && e.dataTransfer.files;
        if (files && files.length > 0) {
            loadCceDiffExcelFile(files[0], side);
        }
    });
}

function handleCceDiffFileInput(e, side) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    loadCceDiffExcelFile(file, side);
    e.target.value = '';
}

function normalizeCceDiffKey(val) {
    return stripHTML(val || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function getCceDiffCellText(cell) {
    if (!cell || cell.value === null || cell.value === undefined) return '';
    const val = cell.value;
    if (val instanceof Date) {
        if (val.getFullYear() <= 1900) {
            return getCellValue(cell);
        }
        const y = val.getFullYear();
        const m = String(val.getMonth() + 1).padStart(2, '0');
        const d = String(val.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    return stripHTML(getCellValue(cell)).trim();
}

function parseCceDiffWorksheet(ws) {
    const pageName = (ws.name || '').trim();
    let headerRowIdx = 1;
    const colMap = {};

    for (let r = 1; r <= Math.min(5, ws.rowCount); r++) {
        const row = ws.getRow(r);
        const texts = [];
        row.eachCell((cell, colNum) => {
            const t = getCceDiffCellText(cell).replace(/\s+/g, '');
            texts.push({ t, colNum });
        });
        if (texts.some(x => x.t.includes('항목코드') || x.t.includes('정보보호시스템') || x.t.includes('솔루션명'))) {
            headerRowIdx = r;
            texts.forEach(({ t, colNum }) => { colMap[t] = colNum; });
            break;
        }
    }

    const getCol = (row, ...names) => {
        for (const n of names) {
            const key = n.replace(/\s+/g, '');
            if (colMap[key]) {
                return getCceDiffCellText(row.getCell(colMap[key]));
            }
        }
        return '';
    };

    const rows = [];
    const dupCounter = new Map();

    for (let r = headerRowIdx + 1; r <= ws.rowCount; r++) {
        const row = ws.getRow(r);
        const system = getCol(row, '정보보호시스템', '솔루션명');
        const detail = getCol(row, '세부내역');
        const os = getCol(row, 'OS');
        const type = getCol(row, '유형');
        const target = getCol(row, '진단대상');
        const tag = getCol(row, '태그명');
        const risk = getCol(row, '위험도');
        const itemCode = getCol(row, '항목코드');
        const category = getCol(row, '분류명');
        const itemName = getCol(row, '항목명');
        const diagResult = getCol(row, '진단결과');
        const actionResult = getCol(row, '조치결과');
        const currentResult = getCol(row, '현재결과');
        const criteria = getCol(row, '진단기준', '진단 기준');
        const status = getCol(row, '진단현황');
        const remediation = getCol(row, '조치방법');
        const rawDue = getCol(row, '조치기한', '조치 기한');
        const dueDate = (typeof normalizeDateForInput === 'function' ? normalizeDateForInput(rawDue) : '') || rawDue;
        const actionRequest = getCol(row, '조치요청', '조치 요청');
        const approver = getCol(row, '결재요청자', '결재 요청자');

        if (!system && !detail && !itemCode && !itemName && !dueDate && !actionRequest) continue;

        const baseKey = [
            normalizeCceDiffKey(system),
            normalizeCceDiffKey(detail),
            normalizeCceDiffKey(target),
            normalizeCceDiffKey(itemCode)
        ].join('||');

        const count = (dupCounter.get(baseKey) || 0) + 1;
        dupCounter.set(baseKey, count);
        const rowKey = count === 1 ? baseKey : `${baseKey}||#${count}`;

        rows.push({
            rowKey,
            excelRow: r,
            system,
            detail,
            os,
            type,
            target,
            tag,
            risk,
            itemCode,
            category,
            itemName,
            diagResult,
            actionResult,
            currentResult,
            criteria,
            status,
            remediation,
            dueDate,
            actionRequest,
            approver
        });
    }

    return {
        pageName,
        rows
    };
}

async function parseCceDiffWorkbook(arrayBuffer, fileName) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(arrayBuffer);

    const pages = [];
    let totalRows = 0;

    wb.worksheets.forEach(ws => {
        const parsed = parseCceDiffWorksheet(ws);
        pages.push(parsed);
        totalRows += parsed.rows.length;
    });

    return {
        fileName,
        pages,
        pageMap: new Map(pages.map(p => [p.pageName, p])),
        sheetCount: pages.length,
        totalRows
    };
}

function loadCceDiffExcelFile(file, side) {
    if (!file.name.match(/\.(xlsx|xls)$/i)) {
        showToast('엑셀 파일(.xlsx, .xls)만 업로드할 수 있습니다.');
        return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
        try {
            const parsed = await parseCceDiffWorkbook(event.target.result, file.name);
            if (side === 'before') {
                cceDiffState.beforeFile = file.name;
                cceDiffState.beforeData = parsed;
            } else {
                cceDiffState.afterFile = file.name;
                cceDiffState.afterData = parsed;
            }

            updateCceDiffUploadUI();
            showToast(`${side === 'before' ? '변경전' : '변경후'} 파일이 로드되었습니다. (${parsed.sheetCount}개 페이지, ${parsed.totalRows}건)`);

            if (cceDiffState.beforeData && cceDiffState.afterData) {
                runCceDiffCompare();
            }
        } catch (err) {
            console.error('CCE 엑셀 파싱 오류:', err);
            alert('엑셀 파일을 읽는 중 오류가 발생했습니다.\nCCE 작성 엑셀 파일(.xlsx)인지 확인해 주세요.');
        }
    };
    reader.readAsArrayBuffer(file);
}

function updateCceDiffUploadUI() {
    const updateSide = (side, data) => {
        const card = document.getElementById(`cce-diff-drop-${side}`);
        const nameEl = document.getElementById(`cce-diff-${side}-filename`);
        const metaEl = document.getElementById(`cce-diff-${side}-meta`);
        if (!card || !nameEl || !metaEl) return;

        if (data) {
            card.classList.add('loaded');
            nameEl.textContent = data.fileName;
            metaEl.textContent = `페이지 ${data.sheetCount}개 · 점검 항목 ${data.totalRows}건`;
        } else {
            card.classList.remove('loaded');
            nameEl.textContent = '파일을 선택하거나 이곳에 드래그하세요';
            metaEl.textContent = 'CCE 작성 엑셀 저장 파일 (.xlsx)';
        }
    };

    updateSide('before', cceDiffState.beforeData);
    updateSide('after', cceDiffState.afterData);
}

function runCceDiffCompare() {
    if (!cceDiffState.beforeData || !cceDiffState.afterData) {
        showToast('변경전 파일과 변경후 파일을 모두 업로드해 주세요.');
        return;
    }

    const beforeWb = cceDiffState.beforeData;
    const afterWb = cceDiffState.afterData;
    const diffs = [];

    const allPageNames = [];
    beforeWb.pages.forEach(p => { if (!allPageNames.includes(p.pageName)) allPageNames.push(p.pageName); });
    afterWb.pages.forEach(p => { if (!allPageNames.includes(p.pageName)) allPageNames.push(p.pageName); });

    const compareExtraFields = [
        { key: 'os', label: 'OS' },
        { key: 'type', label: '유형' },
        { key: 'risk', label: '위험도' },
        { key: 'category', label: '분류명' },
        { key: 'itemName', label: '항목명' },
        { key: 'diagResult', label: '진단결과' },
        { key: 'actionResult', label: '조치결과' },
        { key: 'currentResult', label: '현재결과' },
        { key: 'tag', label: '태그명' },
        { key: 'approver', label: '결재 요청자' },
        { key: 'criteria', label: '진단 기준', longText: true },
        { key: 'status', label: '진단현황', longText: true },
        { key: 'remediation', label: '조치방법', longText: true }
    ];

    allPageNames.forEach(pageName => {
        const bPage = beforeWb.pageMap.get(pageName);
        const aPage = afterWb.pageMap.get(pageName);

        // 신규 페이지
        if (!bPage && aPage) {
            aPage.rows.forEach(aRow => {
                diffs.push({
                    type: 'added',
                    pageName,
                    beforeRow: null,
                    afterRow: aRow.excelRow,
                    system: aRow.system,
                    detail: aRow.detail,
                    os: aRow.os,
                    itemType: aRow.type,
                    target: aRow.target,
                    risk: aRow.risk,
                    itemCode: aRow.itemCode,
                    category: aRow.category,
                    itemName: aRow.itemName,
                    beforeDueDate: '',
                    afterDueDate: aRow.dueDate,
                    beforeActionRequest: '',
                    afterActionRequest: aRow.actionRequest,
                    changeSummary: '신규 페이지 추가'
                });
            });
            return;
        }

        // 삭제된 페이지
        if (bPage && !aPage) {
            bPage.rows.forEach(bRow => {
                diffs.push({
                    type: 'removed',
                    pageName,
                    beforeRow: bRow.excelRow,
                    afterRow: null,
                    system: bRow.system,
                    detail: bRow.detail,
                    os: bRow.os,
                    itemType: bRow.type,
                    target: bRow.target,
                    risk: bRow.risk,
                    itemCode: bRow.itemCode,
                    category: bRow.category,
                    itemName: bRow.itemName,
                    beforeDueDate: bRow.dueDate,
                    afterDueDate: '',
                    beforeActionRequest: bRow.actionRequest,
                    afterActionRequest: '',
                    changeSummary: '페이지 삭제'
                });
            });
            return;
        }

        const bRowMap = new Map(bPage.rows.map(r => [r.rowKey, r]));
        const aRowMap = new Map(aPage.rows.map(r => [r.rowKey, r]));

        const allRowKeys = [];
        bPage.rows.forEach(r => { if (!allRowKeys.includes(r.rowKey)) allRowKeys.push(r.rowKey); });
        aPage.rows.forEach(r => { if (!allRowKeys.includes(r.rowKey)) allRowKeys.push(r.rowKey); });

        allRowKeys.forEach(rowKey => {
            const bRow = bRowMap.get(rowKey);
            const aRow = aRowMap.get(rowKey);

            if (!bRow && aRow) {
                diffs.push({
                    type: 'added',
                    pageName,
                    beforeRow: null,
                    afterRow: aRow.excelRow,
                    system: aRow.system,
                    detail: aRow.detail,
                    os: aRow.os,
                    itemType: aRow.type,
                    target: aRow.target,
                    risk: aRow.risk,
                    itemCode: aRow.itemCode,
                    category: aRow.category,
                    itemName: aRow.itemName,
                    beforeDueDate: '',
                    afterDueDate: aRow.dueDate,
                    beforeActionRequest: '',
                    afterActionRequest: aRow.actionRequest,
                    changeSummary: '신규 항목 추가'
                });
                return;
            }

            if (bRow && !aRow) {
                diffs.push({
                    type: 'removed',
                    pageName,
                    beforeRow: bRow.excelRow,
                    afterRow: null,
                    system: bRow.system,
                    detail: bRow.detail,
                    os: bRow.os,
                    itemType: bRow.type,
                    target: bRow.target,
                    risk: bRow.risk,
                    itemCode: bRow.itemCode,
                    category: bRow.category,
                    itemName: bRow.itemName,
                    beforeDueDate: bRow.dueDate,
                    afterDueDate: '',
                    beforeActionRequest: bRow.actionRequest,
                    afterActionRequest: '',
                    changeSummary: '항목 삭제'
                });
                return;
            }

            // 양쪽 모두 존재하는 항목 비교
            const reasons = [];
            if ((bRow.dueDate || '') !== (aRow.dueDate || '')) {
                reasons.push('조치 기한 변경');
            }
            if ((bRow.actionRequest || '') !== (aRow.actionRequest || '')) {
                reasons.push('조치 요청 변경');
            }

            compareExtraFields.forEach(f => {
                const bv = (bRow[f.key] || '').trim();
                const av = (aRow[f.key] || '').trim();
                if (bv !== av) {
                    if (f.longText) {
                        reasons.push(`${f.label} 변경`);
                    } else {
                        reasons.push(`${f.label}(${bv || '빈값'}→${av || '빈값'})`);
                    }
                }
            });

            if (reasons.length > 0) {
                diffs.push({
                    type: 'modified',
                    pageName,
                    beforeRow: bRow.excelRow,
                    afterRow: aRow.excelRow,
                    system: aRow.system || bRow.system,
                    detail: aRow.detail || bRow.detail,
                    os: aRow.os || bRow.os,
                    itemType: aRow.type || bRow.type,
                    target: aRow.target || bRow.target,
                    risk: aRow.risk || bRow.risk,
                    itemCode: aRow.itemCode || bRow.itemCode,
                    category: aRow.category || bRow.category,
                    itemName: aRow.itemName || bRow.itemName,
                    beforeDueDate: bRow.dueDate || '',
                    afterDueDate: aRow.dueDate || '',
                    beforeActionRequest: bRow.actionRequest || '',
                    afterActionRequest: aRow.actionRequest || '',
                    changeSummary: reasons.join(' · ')
                });
            }
        });
    });

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    cceDiffState.comparedAt = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    cceDiffState.allDiffs = diffs;
    cceDiffState.activeTypeFilter = 'all';

    populateCceDiffFilters();
    updateCceDiffSummaryCards();
    renderCceDiffTable();

    if (diffs.length === 0) {
        showToast('변경전과 변경후 파일 간에 수정된 사항이 없습니다.');
    } else {
        showToast(`총 ${diffs.length}건의 변경사항이 검출되었습니다.`);
    }
}

function populateCceDiffFilters() {
    const pageSelect = document.getElementById('cce-diff-page-filter');
    const sysSelect = document.getElementById('cce-diff-system-filter');
    const typeSelect = document.getElementById('cce-diff-type-filter');
    const searchInput = document.getElementById('cce-diff-search-input');

    const pages = [...new Set(cceDiffState.allDiffs.map(d => d.pageName))];
    const systems = [...new Set(cceDiffState.allDiffs.map(d => d.system).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }));

    if (pageSelect) {
        pageSelect.innerHTML = '<option value="all">전체 페이지</option>';
        pages.forEach(p => {
            const op = document.createElement('option');
            op.value = p;
            op.textContent = p;
            pageSelect.appendChild(op);
        });
    }

    if (sysSelect) {
        sysSelect.innerHTML = '<option value="all">전체 시스템</option>';
        systems.forEach(s => {
            const op = document.createElement('option');
            op.value = s;
            op.textContent = s;
            sysSelect.appendChild(op);
        });
    }

    if (typeSelect) typeSelect.value = 'all';
    if (searchInput) searchInput.value = '';
}

function updateCceDiffSummaryCards() {
    const total = cceDiffState.allDiffs.length;
    const modified = cceDiffState.allDiffs.filter(d => d.type === 'modified').length;
    const added = cceDiffState.allDiffs.filter(d => d.type === 'added').length;
    const removed = cceDiffState.allDiffs.filter(d => d.type === 'removed').length;

    const setTxt = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
    };
    setTxt('cce-diff-stat-total', total);
    setTxt('cce-diff-stat-modified', modified);
    setTxt('cce-diff-stat-added', added);
    setTxt('cce-diff-stat-removed', removed);

    document.querySelectorAll('#tab-cce-diff .v-card').forEach(card => {
        card.classList.toggle('active', card.getAttribute('data-filter') === cceDiffState.activeTypeFilter);
    });
}

function filterCceDiffByCard(type, cardEl) {
    cceDiffState.activeTypeFilter = type;
    const typeSelect = document.getElementById('cce-diff-type-filter');
    if (typeSelect) typeSelect.value = type;
    document.querySelectorAll('#tab-cce-diff .v-card').forEach(c => c.classList.remove('active'));
    if (cardEl) cardEl.classList.add('active');
    renderCceDiffTable();
}

function onCceDiffTypeSelectChange() {
    const typeSelect = document.getElementById('cce-diff-type-filter');
    const val = typeSelect ? typeSelect.value : 'all';
    cceDiffState.activeTypeFilter = val;
    document.querySelectorAll('#tab-cce-diff .v-card').forEach(card => {
        card.classList.toggle('active', card.getAttribute('data-filter') === val);
    });
    renderCceDiffTable();
}

function formatCceDiffRowLoc(d) {
    if (d.beforeRow && d.afterRow && d.beforeRow !== d.afterRow) {
        return `${d.beforeRow}행→${d.afterRow}행`;
    }
    if (d.beforeRow) return `${d.beforeRow}행`;
    if (d.afterRow) return `${d.afterRow}행`;
    return '-';
}

function getCceDiffTypeLabel(type) {
    if (type === 'modified') return '수정';
    if (type === 'added') return '추가';
    if (type === 'removed') return '삭제';
    return type;
}

function getCceDiffTypeBadgeHtml(type) {
    if (type === 'modified') return '<span class="badge badge-yellow">수정</span>';
    if (type === 'added') return '<span class="badge badge-green">추가</span>';
    if (type === 'removed') return '<span class="badge badge-red">삭제</span>';
    return `<span class="badge badge-gray">${escapeHtmlText(type)}</span>`;
}

function formatCceBeforeAfterHtml(beforeVal, afterVal, type) {
    const b = String(beforeVal || '').trim();
    const a = String(afterVal || '').trim();

    if (type === 'added') {
        return a ? `<span class="diff-after diff-added-val">${escapeHtmlText(a)}</span>` : '<span class="diff-empty">-</span>';
    }
    if (type === 'removed') {
        return b ? `<span class="diff-before">${escapeHtmlText(b)}</span>` : '<span class="diff-empty">-</span>';
    }
    if (b === a) {
        return a ? `<span class="diff-same">${escapeHtmlText(a)}</span>` : '<span class="diff-empty">-</span>';
    }

    const bDisp = b ? escapeHtmlText(b) : '(빈값)';
    const aDisp = a ? escapeHtmlText(a) : '(삭제)';
    return `<span class="diff-before">${bDisp}</span> <span class="diff-arrow">→</span> <span class="diff-after">${aDisp}</span>`;
}

function formatCceBeforeAfterPlain(beforeVal, afterVal, type) {
    const b = String(beforeVal || '').trim();
    const a = String(afterVal || '').trim();
    if (type === 'added') return a || '-';
    if (type === 'removed') return b || '-';
    if (b === a) return a || '-';
    return `${b || '(빈값)'} → ${a || '(삭제)'}`;
}

function renderCceDiffTable() {
    const tbody = document.getElementById('cce-diff-tbody');
    const countEl = document.getElementById('cce-diff-count');
    if (!tbody) return;

    const pageVal = document.getElementById('cce-diff-page-filter')?.value || 'all';
    const sysVal = document.getElementById('cce-diff-system-filter')?.value || 'all';
    const typeVal = document.getElementById('cce-diff-type-filter')?.value || 'all';
    const keyword = (document.getElementById('cce-diff-search-input')?.value || '').trim().toLowerCase();

    const filtered = cceDiffState.allDiffs.filter(d => {
        if (pageVal !== 'all' && d.pageName !== pageVal) return false;
        if (sysVal !== 'all' && d.system !== sysVal) return false;
        if (typeVal !== 'all' && d.type !== typeVal) return false;
        if (keyword) {
            const hay = [
                d.pageName, d.system, d.detail, d.os, d.itemType, d.target,
                d.risk, d.itemCode, d.category, d.itemName,
                d.beforeDueDate, d.afterDueDate, d.beforeActionRequest, d.afterActionRequest,
                d.changeSummary
            ].join(' ').toLowerCase();
            if (!hay.includes(keyword)) return false;
        }
        return true;
    });

    cceDiffState.filteredDiffs = filtered;
    if (countEl) countEl.textContent = filtered.length;

    if (!cceDiffState.beforeData || !cceDiffState.afterData) {
        tbody.innerHTML = '<tr><td colspan="17" style="text-align: center; color: var(--text-muted); padding: 40px;">상단에서 <strong>변경전</strong>과 <strong>변경후</strong> CCE 작성 엑셀 파일을 업로드하면 변경사항이 자동으로 비교됩니다.</td></tr>';
        setTimeout(syncTopScrollWidth, 30);
        return;
    }

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="17" style="text-align: center; color: var(--text-muted); padding: 40px;">조건에 해당하는 변경사항이 없습니다.</td></tr>';
        setTimeout(syncTopScrollWidth, 30);
        return;
    }

    const fragment = document.createDocumentFragment();
    filtered.forEach((d, idx) => {
        const tr = document.createElement('tr');
        tr.className = `diff-row-${d.type}`;

        const riskBadge = d.risk
            ? `<span class="cce-badge ${typeof getCceRiskBadgeClass === 'function' ? getCceRiskBadgeClass(d.risk) : ''}">${escapeHtmlText(d.risk)}</span>`
            : '-';

        tr.innerHTML = `
            <td style="text-align: center; color: var(--text-sub);">${idx + 1}</td>
            <td style="text-align: center;">${getCceDiffTypeBadgeHtml(d.type)}</td>
            <td style="text-align: center; font-weight: 600;">${escapeHtmlText(d.pageName)}</td>
            <td style="text-align: center; font-weight: 600; font-size: 12px;">${escapeHtmlText(formatCceDiffRowLoc(d))}</td>
            <td style="font-weight: 600;">${escapeHtmlText(d.system || '-')}</td>
            <td>${escapeHtmlText(d.detail || '-')}</td>
            <td style="text-align: center;">${escapeHtmlText(d.os || '-')}</td>
            <td style="text-align: center;">${escapeHtmlText(d.itemType || '-')}</td>
            <td>${escapeHtmlText(d.target || '-')}</td>
            <td style="text-align: center;">${riskBadge}</td>
            <td style="text-align: center; font-weight: 600; font-variant-numeric: tabular-nums;">${escapeHtmlText(d.itemCode || '-')}</td>
            <td>${escapeHtmlText(d.category || '-')}</td>
            <td style="text-align: left;">${escapeHtmlText(d.itemName || '-')}</td>
            <td style="text-align: center;">${formatCceBeforeAfterHtml(d.beforeDueDate, d.afterDueDate, d.type)}</td>
            <td style="text-align: left;">${formatCceBeforeAfterHtml(d.beforeActionRequest, d.afterActionRequest, d.type)}</td>
            <td style="font-size: 12px; text-align: left; color: var(--text-main);">${escapeHtmlText(d.changeSummary)}</td>
            <td style="text-align: center; font-size: 16px; color: var(--text-sub);">☐</td>
        `;
        fragment.appendChild(tr);
    });

    tbody.innerHTML = '';
    tbody.appendChild(fragment);
    setTimeout(syncTopScrollWidth, 30);
}

function resetCceDiff() {
    cceDiffState.beforeFile = null;
    cceDiffState.afterFile = null;
    cceDiffState.beforeData = null;
    cceDiffState.afterData = null;
    cceDiffState.allDiffs = [];
    cceDiffState.filteredDiffs = [];
    cceDiffState.activeTypeFilter = 'all';
    cceDiffState.comparedAt = '';

    updateCceDiffUploadUI();
    populateCceDiffFilters();
    updateCceDiffSummaryCards();
    renderCceDiffTable();
    showToast('CCE 변경 비교 데이터가 초기화되었습니다.');
}

function printCceDiff() {
    if (!cceDiffState.beforeData || !cceDiffState.afterData) {
        showToast('출력할 비교 데이터가 없습니다. 변경전/변경후 파일을 먼저 업로드해 주세요.');
        return;
    }
    if (cceDiffState.filteredDiffs.length === 0) {
        showToast('출력할 변경사항이 없습니다.');
        return;
    }

    const rows = cceDiffState.filteredDiffs;
    const modCnt = rows.filter(d => d.type === 'modified').length;
    const addCnt = rows.filter(d => d.type === 'added').length;
    const remCnt = rows.filter(d => d.type === 'removed').length;

    const metaText = `변경전: ${cceDiffState.beforeFile}  →  변경후: ${cceDiffState.afterFile}  |  비교일시: ${cceDiffState.comparedAt}  |  총 ${rows.length}건 (수정 ${modCnt}, 추가 ${addCnt}, 삭제 ${remCnt})`;

    const container = document.getElementById('cce-print-container');
    if (!container) {
        window.print();
        return;
    }

    const headersHtml = `
        <th style="width: 3%; white-space: nowrap;">No</th>
        <th style="width: 4%; white-space: nowrap;">구분</th>
        <th style="width: 5%; white-space: nowrap;">페이지</th>
        <th style="width: 4.5%; white-space: nowrap;">원본행</th>
        <th style="width: 8%;">세부내역</th>
        <th style="width: 5%; white-space: nowrap;">OS</th>
        <th style="width: 4%; white-space: nowrap;">유형</th>
        <th style="width: 7%;">진단대상</th>
        <th style="width: 4%; white-space: nowrap;">위험도</th>
        <th style="width: 6.5%; white-space: nowrap;">항목코드</th>
        <th style="width: 6.5%;">분류명</th>
        <th style="width: 16%;">항목명</th>
        <th style="width: 9%;">조치 기한 (전→후)</th>
        <th style="width: 8.5%;">조치 요청 (전→후)</th>
        <th style="width: 7%;">변경내용</th>
        <th style="width: 2%; white-space: nowrap;">확인</th>
    `;

    const rowsHtml = rows.map((d, i) => `
        <tr>
            <td style="text-align:center; white-space:nowrap;">${i + 1}</td>
            <td style="text-align:center; font-weight:700; white-space:nowrap;">${escapeHtmlText(getCceDiffTypeLabel(d.type))}</td>
            <td style="text-align:center;">${escapeHtmlText(d.pageName)}</td>
            <td style="text-align:center; white-space:nowrap;">${escapeHtmlText(formatCceDiffRowLoc(d))}</td>
            <td>${escapeHtmlText(d.detail || '-')}</td>
            <td style="text-align:center; white-space:nowrap;">${escapeHtmlText(d.os || '-')}</td>
            <td style="text-align:center; white-space:nowrap;">${escapeHtmlText(d.itemType || '-')}</td>
            <td>${escapeHtmlText(d.target || '-')}</td>
            <td style="text-align:center; white-space:nowrap;">${escapeHtmlText(d.risk || '-')}</td>
            <td style="text-align:center; font-weight:600; white-space:nowrap;">${escapeHtmlText(d.itemCode || '-')}</td>
            <td>${escapeHtmlText(d.category || '-')}</td>
            <td>${escapeHtmlText(d.itemName || '-')}</td>
            <td style="text-align:center;">${escapeHtmlText(formatCceBeforeAfterPlain(d.beforeDueDate, d.afterDueDate, d.type))}</td>
            <td>${escapeHtmlText(formatCceBeforeAfterPlain(d.beforeActionRequest, d.afterActionRequest, d.type))}</td>
            <td>${escapeHtmlText(d.changeSummary || '')}</td>
            <td style="text-align:center; white-space:nowrap;">☐</td>
        </tr>
    `).join('');

    container.innerHTML = `
        <div class="cce-print-page">
            <div class="cce-print-header">
                <h2>CCE 취약점 변경사항 내역서 (원본 수기 수정용)</h2>
                <div class="cce-print-meta">${escapeHtmlText(metaText)}</div>
            </div>
            <table class="cce-print-table cce-print-table-dense">
                <thead><tr>${headersHtml}</tr></thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        </div>
    `;

    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    if (typeof executeCcePrintWithTitle === 'function') {
        executeCcePrintWithTitle(`CCE_변경내역_${dateStr}`);
    } else {
        window.print();
    }
}

async function exportCceDiffExcel() {
    if (!cceDiffState.beforeData || !cceDiffState.afterData) {
        showToast('다운로드할 비교 데이터가 없습니다. 변경전/변경후 파일을 먼저 업로드해 주세요.');
        return;
    }
    if (cceDiffState.filteredDiffs.length === 0) {
        showToast('다운로드할 변경사항이 없습니다.');
        return;
    }

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('CCE 변경사항');

    const modCnt = cceDiffState.filteredDiffs.filter(d => d.type === 'modified').length;
    const addCnt = cceDiffState.filteredDiffs.filter(d => d.type === 'added').length;
    const remCnt = cceDiffState.filteredDiffs.filter(d => d.type === 'removed').length;

    ws.addRow(['CCE 취약점 변경사항 내역서 (원본 수기 수정용)']);
    ws.mergeCells('A1:S1');
    const titleCell = ws.getCell('A1');
    titleCell.font = { name: '맑은 고딕', size: 14, bold: true, color: { argb: 'FF1E293B' } };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(1).height = 28;

    ws.addRow([
        `변경전: ${cceDiffState.beforeFile}  →  변경후: ${cceDiffState.afterFile}  |  비교일시: ${cceDiffState.comparedAt}  |  총 ${cceDiffState.filteredDiffs.length}건 (수정 ${modCnt}, 추가 ${addCnt}, 삭제 ${remCnt})`
    ]);
    ws.mergeCells('A2:S2');
    const metaCell = ws.getCell('A2');
    metaCell.font = { name: '맑은 고딕', size: 10, color: { argb: 'FF475569' } };
    metaCell.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(2).height = 20;

    ws.addRow([]);

    const headers = [
        'No', '구분', '페이지(시트)', '원본행', '정보보호시스템', '세부내역',
        'OS', '유형', '진단대상', '위험도', '항목코드', '분류명', '항목명',
        '변경전 조치 기한', '변경후 조치 기한', '변경전 조치 요청', '변경후 조치 요청',
        '변경내용', '반영확인'
    ];
    const headerRow = ws.addRow(headers);
    headerRow.height = 24;
    headerRow.eachCell(c => {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
        c.font = { name: '맑은 고딕', color: { argb: 'FFFFFFFF' }, bold: true, size: 10 };
        c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
    });

    const colWidths = [6, 8, 14, 11, 18, 16, 10, 10, 14, 8, 12, 14, 28, 14, 14, 18, 18, 28, 9];
    colWidths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

    cceDiffState.filteredDiffs.forEach((d, idx) => {
        const row = ws.addRow([
            idx + 1,
            getCceDiffTypeLabel(d.type),
            d.pageName,
            formatCceDiffRowLoc(d),
            d.system || '-',
            d.detail || '-',
            d.os || '-',
            d.itemType || '-',
            d.target || '-',
            d.risk || '-',
            d.itemCode || '-',
            d.category || '-',
            d.itemName || '-',
            d.beforeDueDate || '',
            d.afterDueDate || '',
            d.beforeActionRequest || '',
            d.afterActionRequest || '',
            d.changeSummary || '',
            '☐'
        ]);

        const typeFill = d.type === 'modified' ? 'FFFEF9C3' : (d.type === 'added' ? 'FFDCFCE7' : 'FFFEE2E2');
        const typeFontColor = d.type === 'modified' ? 'FFA16207' : (d.type === 'added' ? 'FF15803D' : 'FFDC2626');
        const dueChanged = d.beforeDueDate !== d.afterDueDate;
        const reqChanged = d.beforeActionRequest !== d.afterActionRequest;

        row.eachCell((c, colNum) => {
            c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
            c.alignment = {
                vertical: 'middle',
                horizontal: [5, 6, 9, 12, 13, 16, 17, 18].includes(colNum) ? 'left' : 'center',
                wrapText: false
            };

            if (colNum === 2) {
                c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: typeFill } };
                c.font = { name: '맑은 고딕', bold: true, color: { argb: typeFontColor } };
            }
            if (colNum === 15 && dueChanged) {
                c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
                c.font = { name: '맑은 고딕', bold: true, color: { argb: 'FFB45309' } };
            }
            if (colNum === 17 && reqChanged) {
                c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
                c.font = { name: '맑은 고딕', bold: true, color: { argb: 'FFB45309' } };
            }
        });
    });

    ws.views = [{ state: 'frozen', ySplit: 4 }];
    ws.autoFilter = { from: 'A4', to: 'S4' };

    const wsSum = wb.addWorksheet('페이지별 요약');
    wsSum.columns = [
        { header: '페이지(시트)', width: 22 },
        { header: '수정', width: 12 },
        { header: '추가', width: 12 },
        { header: '삭제', width: 12 },
        { header: '합계', width: 12 }
    ];
    wsSum.getRow(1).height = 24;
    wsSum.getRow(1).eachCell(c => {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
        c.font = { name: '맑은 고딕', color: { argb: 'FFFFFFFF' }, bold: true, size: 10 };
        c.alignment = { horizontal: 'center', vertical: 'middle' };
        c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
    });

    const pageStats = new Map();
    cceDiffState.filteredDiffs.forEach(d => {
        if (!pageStats.has(d.pageName)) {
            pageStats.set(d.pageName, { modified: 0, added: 0, removed: 0 });
        }
        pageStats.get(d.pageName)[d.type]++;
    });

    pageStats.forEach((st, pName) => {
        const sum = st.modified + st.added + st.removed;
        const r = wsSum.addRow([pName, st.modified, st.added, st.removed, sum]);
        r.eachCell((c, colNum) => {
            c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
            c.alignment = { horizontal: colNum === 1 ? 'left' : 'center', vertical: 'middle', wrapText: false };
        });
    });

    const totalRow = wsSum.addRow(['합계', modCnt, addCnt, remCnt, cceDiffState.filteredDiffs.length]);
    totalRow.eachCell((c, colNum) => {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        c.font = { name: '맑은 고딕', bold: true };
        c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        c.alignment = { horizontal: colNum === 1 ? 'left' : 'center', vertical: 'middle', wrapText: false };
    });

    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const buf = await wb.xlsx.writeBuffer();
    if (typeof downloadExcelBuffer === 'function') {
        downloadExcelBuffer(buf, `CCE_변경내역_${dateStr}.xlsx`);
    } else {
        const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `CCE_변경내역_${dateStr}.xlsx`;
        a.click();
    }
    showToast(`엑셀 저장 완료: CCE_변경내역_${dateStr}.xlsx`);
}