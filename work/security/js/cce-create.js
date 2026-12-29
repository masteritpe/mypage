// ==========================================
// === CCE 작성 (변경 양식 19개 컬럼, 월별 페이지, 엑셀 연동, 필터, 출력) ===
// ==========================================

const CCE_EXCEL_HEADERS = [
    '정보보호시스템', '세부내역', 'OS', '유형', '진단대상', '태그명', '위험도', '항목코드', '분류명',
    '항목명', '진단결과', '조치결과', '현재결과', '진단 기준', '진단현황', '조치방법',
    '조치 기한', '조치 요청', '결재 요청자'
];

const CCE_EXCEL_COL_WIDTHS = [16, 14, 10, 10, 14, 12, 9, 13, 14, 28, 11, 11, 11, 42, 42, 42, 14, 14, 14];

const CCE_RISK_OPTIONS = ['상', '중', '하'];
const CCE_RESULT_OPTIONS = ['양호', '취약', 'N/A', '예외', '-'];

let currentCcePageName = '';
let cceRowsData = [];
let cceUploadMode = 'replace';
let cceModalContext = { rowIndex: -1, field: '' };
let cceSelectedRowIndices = new Set();
let lastCheckedCceDisplayIdx = -1;
let showCceUnsubmittedOnly = false;

function sanitizeCceFilenamePart(str) {
    return String(str || '').trim().replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ');
}

function buildCceFilteredFilename(prefix, monthName, systemVal, detailVal) {
    const parts = [prefix];
    if (monthName && monthName !== 'ALL') parts.push(sanitizeCceFilenamePart(monthName));
    if (systemVal && systemVal !== 'ALL') parts.push(sanitizeCceFilenamePart(systemVal));
    if (detailVal && detailVal !== 'ALL') parts.push(sanitizeCceFilenamePart(detailVal));
    return parts.join('_');
}

function getDefaultCceMonthName() {
    const now = new Date();
    return `${now.getFullYear()}년 ${now.getMonth() + 1}월`;
}

function createEmptyCceRow(overrides = {}) {
    return {
        system: '',
        detail: '',
        os: '',
        type: '',
        target: '',
        tag: '',
        risk: '중',
        itemCode: '',
        category: '',
        itemName: '',
        diagResult: '취약',
        actionResult: '-',
        currentResult: '취약',
        criteria: '',
        status: '',
        remediation: '',
        dueDate: '',
        actionRequest: '',
        approver: '',
        ...overrides
    };
}

function initCceCreate() {
    const datalist = document.getElementById('cce-system-datalist');
    if (datalist && typeof FIXED_16_SYSTEMS !== 'undefined') {
        datalist.innerHTML = FIXED_16_SYSTEMS.map(s => `<option value="${escapeHtmlText(s)}"></option>`).join('');
    }

    const uploadInput = document.getElementById('excel-upload-cce');
    if (uploadInput) {
        uploadInput.addEventListener('change', handleCceExcelUpload);
    }
}

async function getAllCcePages() {
    const allTables = await getAllFromDB('tables');
    const pages = allTables.filter(t => t.id && t.id.startsWith('cce_page_'));
    pages.sort((a, b) => (a.pageName || '').localeCompare(b.pageName || '', undefined, { numeric: true, sensitivity: 'base' }));
    return pages;
}

function renderCcePageSelector(pages, selectedName) {
    const sel = document.getElementById('cce-page-selector');
    if (!sel) return '';
    sel.innerHTML = '';
    pages.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.pageName;
        opt.textContent = p.pageName;
        sel.appendChild(opt);
    });
    const target = pages.some(p => p.pageName === selectedName)
        ? selectedName
        : (pages[pages.length - 1]?.pageName || '');
    sel.value = target;
    currentCcePageName = target;
    return target;
}

async function loadCcePageFromDB(pageName) {
    if (!pageName) return;
    currentCcePageName = pageName;
    const record = await getFromDB('tables', 'cce_page_' + pageName);
    cceRowsData = (record && Array.isArray(record.rows))
        ? record.rows.map(r => createEmptyCceRow({
            ...r,
            system: r.system || r.solution || ''
        }))
        : [];
    cceSelectedRowIndices.clear();
    lastCheckedCceDisplayIdx = -1;
    refreshCceCreateFilterOptions();
    renderCceCreateTable();
    applyLockState();
}

async function saveCceCreateData() {
    if (!currentCcePageName) return;
    await saveToDB('tables', {
        id: 'cce_page_' + currentCcePageName,
        pageName: currentCcePageName,
        rows: cceRowsData,
        updatedAt: new Date().toISOString()
    });
}

async function onCcePageChange() {
    await saveCceCreateData();
    const sel = document.getElementById('cce-page-selector');
    if (!sel || !sel.value) return;
    resetCceCreateFilters(false);
    await loadCcePageFromDB(sel.value);
}

function addCcePage() {
    const input = document.getElementById('new-cce-page-name');
    if (input) input.value = getDefaultCceMonthName();
    const modal = document.getElementById('cce-page-create-modal');
    if (modal) {
        modal.classList.add('active');
        setTimeout(() => { if (input) { input.focus(); input.select(); } }, 50);
    }
}

function closeCcePageCreateModal() {
    const modal = document.getElementById('cce-page-create-modal');
    if (modal) modal.classList.remove('active');
}

async function confirmAddCcePage() {
    const input = document.getElementById('new-cce-page-name');
    const trimmed = (input?.value || '').trim();
    if (!trimmed) {
        alert('페이지 이름을 입력해주세요.');
        return;
    }
    const existing = await getFromDB('tables', 'cce_page_' + trimmed);
    if (existing) {
        alert('이미 존재하는 페이지 이름입니다.');
        return;
    }
    await saveCceCreateData();
    await saveToDB('tables', { id: 'cce_page_' + trimmed, pageName: trimmed, rows: [] });
    const pages = await getAllCcePages();
    renderCcePageSelector(pages, trimmed);
    closeCcePageCreateModal();
    await loadCcePageFromDB(trimmed);
    showToast(`'${trimmed}' 페이지가 생성되었습니다.`);
}

async function openCcePageManagerModal() {
    await saveCceCreateData();
    const pages = await getAllCcePages();
    const selector = document.getElementById('manage-cce-page-selector');
    const nameInput = document.getElementById('manage-cce-page-name');
    if (!selector || !nameInput) return;

    if (pages.length === 0) {
        alert('관리할 페이지가 없습니다.');
        return;
    }

    selector.innerHTML = '';
    pages.forEach(p => {
        const op = document.createElement('option');
        op.value = p.pageName;
        op.textContent = p.pageName;
        selector.appendChild(op);
    });

    const target = pages.some(p => p.pageName === currentCcePageName)
        ? currentCcePageName
        : pages[pages.length - 1].pageName;
    selector.value = target;
    nameInput.value = target;

    const modal = document.getElementById('cce-page-manager-modal');
    if (modal) modal.classList.add('active');
}

function closeCcePageManagerModal() {
    const modal = document.getElementById('cce-page-manager-modal');
    if (modal) modal.classList.remove('active');
}

async function renameSelectedCcePage() {
    const selector = document.getElementById('manage-cce-page-selector');
    const nameInput = document.getElementById('manage-cce-page-name');
    const oldName = selector?.value || '';
    const newName = (nameInput?.value || '').trim();

    if (!oldName || !newName) {
        alert('변경할 페이지 이름을 입력해주세요.');
        return;
    }
    if (oldName === newName) {
        closeCcePageManagerModal();
        return;
    }

    const existing = await getFromDB('tables', 'cce_page_' + newName);
    if (existing) {
        alert('이미 존재하는 페이지 이름입니다.');
        return;
    }

    await saveCceCreateData();
    const pageData = await getFromDB('tables', 'cce_page_' + oldName);
    if (!pageData) return;

    const updatedData = { ...pageData, id: 'cce_page_' + newName, pageName: newName };
    const tx = db.transaction('tables', 'readwrite');
    const store = tx.objectStore('tables');
    store.delete('cce_page_' + oldName);
    store.put(updatedData);
    await new Promise(resolve => { tx.oncomplete = resolve; });

    if (currentCcePageName === oldName) {
        currentCcePageName = newName;
    }

    const pages = await getAllCcePages();
    renderCcePageSelector(pages, currentCcePageName);
    closeCcePageManagerModal();
    showToast(`페이지 이름이 '${newName}'(으)로 변경되었습니다.`);
}

async function deleteSelectedCcePage() {
    const selector = document.getElementById('manage-cce-page-selector');
    const targetPage = selector?.value || '';
    if (!targetPage) return;

    const pages = await getAllCcePages();
    if (pages.length <= 1) {
        alert('최소 1개의 페이지는 유지해야 합니다.');
        return;
    }
    if (!confirm(`정말로 '${targetPage}' 페이지와 모든 CCE 데이터를 삭제하시겠습니까?`)) return;

    const tx = db.transaction('tables', 'readwrite');
    tx.objectStore('tables').delete('cce_page_' + targetPage);
    await new Promise(resolve => { tx.oncomplete = resolve; });

    const remain = await getAllCcePages();
    const nextTarget = (currentCcePageName === targetPage)
        ? remain[remain.length - 1].pageName
        : currentCcePageName;

    const next = renderCcePageSelector(remain, nextTarget);
    closeCcePageManagerModal();
    if (currentCcePageName === targetPage) {
        await loadCcePageFromDB(next);
    }
    showToast(`'${targetPage}' 페이지가 삭제되었습니다.`);
}

async function clearCceCreatePage() {
    if (!confirm(`현재 페이지('${currentCcePageName}')의 모든 행을 초기화하시겠습니까?`)) return;
    cceRowsData = [];
    cceSelectedRowIndices.clear();
    lastCheckedCceDisplayIdx = -1;
    await saveCceCreateData();
    refreshCceCreateFilterOptions();
    renderCceCreateTable();
    showToast('현재 페이지 데이터가 초기화되었습니다.');
}

function addCceRow() {
    const sysFilter = document.getElementById('cce-filter-system')?.value;
    const detailFilter = document.getElementById('cce-filter-detail')?.value;
    cceRowsData.push(createEmptyCceRow({
        system: (sysFilter && sysFilter !== 'ALL') ? sysFilter : '',
        detail: (detailFilter && detailFilter !== 'ALL') ? detailFilter : ''
    }));
    saveCceCreateData();
    refreshCceCreateFilterOptions();
    renderCceCreateTable();
    applyLockState();
}

function deleteCceRow(index) {
    if (!confirm('해당 CCE 항목을 삭제하시겠습니까?')) return;
    cceRowsData.splice(index, 1);
    cceSelectedRowIndices.clear();
    lastCheckedCceDisplayIdx = -1;
    saveCceCreateData();
    refreshCceCreateFilterOptions();
    renderCceCreateTable();
}

function refreshCceCreateFilterOptions() {
    const sysSel = document.getElementById('cce-filter-system');
    const detailSel = document.getElementById('cce-filter-detail');
    if (!sysSel || !detailSel) return;

    const prevSys = sysSel.value || 'ALL';
    const prevDetail = detailSel.value || 'ALL';

    const systems = sortCceSystemsByBaseOrder(
        [...new Set(cceRowsData.map(r => (r.system || '').trim()).filter(Boolean))]
    );

    sysSel.innerHTML = '<option value="ALL">전체 시스템</option>';
    systems.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s;
        opt.textContent = s;
        sysSel.appendChild(opt);
    });
    sysSel.value = systems.includes(prevSys) ? prevSys : 'ALL';

    updateCceDetailFilterOptions(prevDetail);
}

function updateCceDetailFilterOptions(prevDetail = 'ALL') {
    const sysVal = document.getElementById('cce-filter-system')?.value || 'ALL';
    const detailSel = document.getElementById('cce-filter-detail');
    if (!detailSel) return;

    const filtered = cceRowsData.filter(r => {
        const sys = (r.system || '').trim();
        return sysVal === 'ALL' || sys === sysVal;
    });
    const details = sortCceDetailsByBaseOrder(
        [...new Set(filtered.map(r => (r.detail || '').trim()).filter(Boolean))],
        sysVal
    );

    detailSel.innerHTML = '<option value="ALL">전체 세부내역</option>';
    details.forEach(d => {
        const opt = document.createElement('option');
        opt.value = d;
        opt.textContent = d;
        detailSel.appendChild(opt);
    });
    detailSel.value = details.includes(prevDetail) ? prevDetail : 'ALL';
}

function onCceSystemFilterChange() {
    updateCceDetailFilterOptions('ALL');
    applyCceCreateFilters();
}

function toggleCceUnsubmittedFilter() {
    showCceUnsubmittedOnly = !showCceUnsubmittedOnly;
    updateCceUnsubmittedBtnUI();
    renderCceCreateTable();
}

function updateCceUnsubmittedBtnUI() {
    const btn = document.getElementById('btn-cce-unsubmitted');
    if (!btn) return;
    if (showCceUnsubmittedOnly) {
        btn.classList.remove('btn-secondary');
        btn.classList.add('btn-accent');
        btn.innerHTML = '<i class="fas fa-clock"></i> 회신 미제출 해제';
    } else {
        btn.classList.remove('btn-accent');
        btn.classList.add('btn-secondary');
        btn.innerHTML = '<i class="fas fa-clock"></i> 회신 미제출';
    }
}

function resetCceCreateFilters(shouldRender = true) {
    ['cce-filter-system', 'cce-filter-detail', 'cce-filter-risk', 'cce-filter-result'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = 'ALL';
    });
    const kw = document.getElementById('cce-filter-keyword');
    if (kw) kw.value = '';
    const vo = document.getElementById('cce-filter-vuln-only');
    if (vo) vo.checked = false;

    showCceUnsubmittedOnly = false;
    updateCceUnsubmittedBtnUI();

    if (shouldRender) {
        updateCceDetailFilterOptions('ALL');
        renderCceCreateTable();
    }
}

function getFilteredCceRows() {
    const sysVal = document.getElementById('cce-filter-system')?.value || 'ALL';
    const detailVal = document.getElementById('cce-filter-detail')?.value || 'ALL';
    const riskVal = document.getElementById('cce-filter-risk')?.value || 'ALL';
    const resultVal = document.getElementById('cce-filter-result')?.value || 'ALL';
    const keyword = (document.getElementById('cce-filter-keyword')?.value || '').trim().toLowerCase();
    const vulnOnly = document.getElementById('cce-filter-vuln-only')?.checked || false;

    return cceRowsData
        .map((row, idx) => ({ row, idx }))
        .filter(({ row }) => {
            const sys = (row.system || '').trim();
            const detail = (row.detail || '').trim();
            const actionRes = (row.actionResult || '-').trim();
            const curRes = (row.currentResult || row.diagResult || '').trim();

            if (sysVal !== 'ALL' && sys !== sysVal) return false;
            if (detailVal !== 'ALL' && detail !== detailVal) return false;
            if (riskVal !== 'ALL' && (row.risk || '').trim() !== riskVal) return false;
            if (resultVal !== 'ALL' && actionRes !== resultVal) return false;
            if (vulnOnly && curRes !== '취약' && actionRes !== '취약') return false;
            if (showCceUnsubmittedOnly) {
                const due = (row.dueDate || '').trim();
                const req = (row.actionRequest || '').trim();
                if (due !== '' || req !== '') return false;
            }

            if (keyword) {
                const hay = [
                    sys, detail, row.os, row.type, row.target, row.tag,
                    row.itemCode, row.category, row.itemName, row.approver
                ].join(' ').toLowerCase();
                if (!hay.includes(keyword)) return false;
            }
            return true;
        });
}

function applyCceCreateFilters() {
    renderCceCreateTable();
}

function getCceResultBadgeClass(val) {
    const v = (val || '').trim();
    if (v === '양호') return 'cce-badge-good';
    if (v === '취약') return 'cce-badge-vuln';
    if (v === 'N/A' || v === '예외') return 'cce-badge-na';
    return 'cce-badge-pending';
}

function getCceRiskBadgeClass(val) {
    const v = (val || '').trim();
    if (v === '상') return 'cce-risk-high';
    if (v === '중') return 'cce-risk-mid';
    return 'cce-risk-low';
}

function renderCceSelectOptions(options, currentVal) {
    const list = options.includes(currentVal) || !currentVal ? options : [...options, currentVal];
    return list.map(opt => `<option value="${escapeHtmlText(opt)}" ${opt === currentVal ? 'selected' : ''}>${escapeHtmlText(opt)}</option>`).join('');
}

function renderCceCreateTable() {
    const tbody = document.getElementById('cce-create-tbody');
    if (!tbody) return;

    const filtered = getFilteredCceRows();
    updateCceCreateStats(filtered.map(f => f.row));

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr class="cce-empty-row"><td colspan="22" style="text-align:center; padding:32px; color:var(--text-sub);">표시할 CCE 점검 항목이 없습니다. [행 추가] 또는 [엑셀 업로드]를 이용해 주세요.</td></tr>`;
        syncCceSelectAllCheckbox(filtered);
        setTimeout(syncTopScrollWidth, 30);
        return;
    }

    const html = filtered.map(({ row, idx }, displayIdx) => {
        const isVuln = (row.currentResult || '').trim() === '취약' || (row.actionResult || '').trim() === '취약';
        const rowClass = isVuln ? 'unresolved' : '';
        const isChecked = cceSelectedRowIndices.has(idx);

        return `
        <tr class="${rowClass}" data-row-idx="${idx}">
            <td class="no-print btn-edit-only" style="text-align:center;">
                <input type="checkbox" class="cce-row-chk" data-row-idx="${idx}" data-display-idx="${displayIdx}" ${isChecked ? 'checked' : ''} onclick="onCceRowCheckboxClick(event, ${idx}, ${displayIdx})" style="cursor:pointer;">
            </td>
            <td style="text-align:center; font-weight:600;">${displayIdx + 1}</td>
            <td class="editable-cell" contenteditable="true" onblur="updateCceField(${idx}, 'system', this.innerText.trim(), true)">${escapeHtmlText(row.system)}</td>
            <td class="editable-cell" contenteditable="true" onblur="updateCceField(${idx}, 'detail', this.innerText.trim(), true)">${escapeHtmlText(row.detail)}</td>
            <td class="editable-cell" contenteditable="true" onblur="updateCceField(${idx}, 'os', this.innerText.trim(), false)">${escapeHtmlText(row.os)}</td>
            <td class="editable-cell" contenteditable="true" onblur="updateCceField(${idx}, 'type', this.innerText.trim(), false)">${escapeHtmlText(row.type)}</td>
            <td class="editable-cell" contenteditable="true" onblur="updateCceField(${idx}, 'target', this.innerText.trim(), false)">${escapeHtmlText(row.target)}</td>
            <td class="editable-cell" contenteditable="true" onblur="updateCceField(${idx}, 'tag', this.innerText.trim(), false)">${escapeHtmlText(row.tag)}</td>
            <td>
                <select class="cce-cell-select ${getCceRiskBadgeClass(row.risk)}" onchange="updateCceField(${idx}, 'risk', this.value, true)">
                    ${renderCceSelectOptions(CCE_RISK_OPTIONS, row.risk || '중')}
                </select>
            </td>
            <td class="editable-cell" contenteditable="true" style="font-variant-numeric:tabular-nums; font-weight:600;" onblur="updateCceField(${idx}, 'itemCode', this.innerText.trim(), false)">${escapeHtmlText(row.itemCode)}</td>
            <td class="editable-cell" contenteditable="true" onblur="updateCceField(${idx}, 'category', this.innerText.trim(), false)">${escapeHtmlText(row.category)}</td>
            <td>
                <div class="cce-longtext-cell" onclick="openCceDetailModal(${idx}, 'itemName', '항목명')" title="클릭하여 전체 내용 보기/편집">
                    ${renderCceLongTextPreview(row.itemName, '항목명 입력...')}
                </div>
            </td>
            <td>
                <select class="cce-cell-select ${getCceResultBadgeClass(row.diagResult)}" onchange="updateCceField(${idx}, 'diagResult', this.value, true)">
                    ${renderCceSelectOptions(CCE_RESULT_OPTIONS, row.diagResult || '취약')}
                </select>
            </td>
            <td>
                <select class="cce-cell-select ${getCceResultBadgeClass(row.actionResult)}" onchange="updateCceField(${idx}, 'actionResult', this.value, true)">
                    ${renderCceSelectOptions(CCE_RESULT_OPTIONS, row.actionResult || '-')}
                </select>
            </td>
            <td>
                <select class="cce-cell-select ${getCceResultBadgeClass(row.currentResult)}" onchange="updateCceField(${idx}, 'currentResult', this.value, true)">
                    ${renderCceSelectOptions(CCE_RESULT_OPTIONS, row.currentResult || '취약')}
                </select>
            </td>
            <td>
                <div class="cce-longtext-cell" onclick="openCceDetailModal(${idx}, 'criteria', '진단 기준')" title="클릭하여 전체 내용 보기/편집">
                    ${renderCceLongTextPreview(row.criteria, '내용 입력...')}
                </div>
            </td>
            <td>
                <div class="cce-longtext-cell" onclick="openCceDetailModal(${idx}, 'status', '진단현황')" title="클릭하여 전체 내용 보기/편집">
                    ${renderCceLongTextPreview(row.status, '내용 입력...')}
                </div>
            </td>
            <td>
                <div class="cce-longtext-cell" onclick="openCceDetailModal(${idx}, 'remediation', '조치방법')" title="클릭하여 전체 내용 보기/편집">
                    ${renderCceLongTextPreview(row.remediation, '내용 입력...')}
                </div>
            </td>
            <td class="editable-cell" contenteditable="true" onblur="updateCceField(${idx}, 'dueDate', this.innerText.trim(), false)">${escapeHtmlText(row.dueDate)}</td>
            <td class="editable-cell" contenteditable="true" onblur="updateCceField(${idx}, 'actionRequest', this.innerText.trim(), false)">${escapeHtmlText(row.actionRequest)}</td>
            <td class="editable-cell" contenteditable="true" onblur="updateCceField(${idx}, 'approver', this.innerText.trim(), false)">${escapeHtmlText(row.approver)}</td>
            <td class="no-print btn-edit-only" style="text-align:center;">
                <button class="btn btn-danger" style="padding:4px 8px; font-size:12px;" onclick="deleteCceRow(${idx})" title="삭제"><i class="fas fa-trash"></i></button>
            </td>
        </tr>`;
    }).join('');

    tbody.innerHTML = html;
    syncCceSelectAllCheckbox(filtered);
    applyLockState();
    setTimeout(syncTopScrollWidth, 30);
}

// ==========================================
// === 체크박스 선택 (Shift 범위 선택 포함) & 일괄적용 ===
// ==========================================

function onCceRowCheckboxClick(event, rowIdx, displayIdx) {
    const checked = event.target.checked;
    const checkboxes = Array.from(document.querySelectorAll('#cce-create-tbody .cce-row-chk'));

    if (event.shiftKey && lastCheckedCceDisplayIdx !== -1) {
        const start = Math.min(lastCheckedCceDisplayIdx, displayIdx);
        const end = Math.max(lastCheckedCceDisplayIdx, displayIdx);
        for (let i = start; i <= end; i++) {
            const chk = checkboxes[i];
            if (!chk) continue;
            chk.checked = checked;
            const rIdx = Number(chk.dataset.rowIdx);
            if (checked) cceSelectedRowIndices.add(rIdx);
            else cceSelectedRowIndices.delete(rIdx);
        }
    } else {
        if (checked) cceSelectedRowIndices.add(rowIdx);
        else cceSelectedRowIndices.delete(rowIdx);
    }

    lastCheckedCceDisplayIdx = displayIdx;
    syncCceSelectAllCheckbox();
}

function toggleAllCceRows(checked) {
    const checkboxes = document.querySelectorAll('#cce-create-tbody .cce-row-chk');
    checkboxes.forEach(chk => {
        chk.checked = checked;
        const rIdx = Number(chk.dataset.rowIdx);
        if (checked) cceSelectedRowIndices.add(rIdx);
        else cceSelectedRowIndices.delete(rIdx);
    });
    lastCheckedCceDisplayIdx = -1;
}

function syncCceSelectAllCheckbox(filteredList) {
    const selectAll = document.getElementById('cce-select-all');
    if (!selectAll) return;
    const list = filteredList || getFilteredCceRows();
    if (list.length === 0) {
        selectAll.checked = false;
        selectAll.indeterminate = false;
        return;
    }
    const selectedCount = list.filter(f => cceSelectedRowIndices.has(f.idx)).length;
    selectAll.checked = selectedCount === list.length;
    selectAll.indeterminate = selectedCount > 0 && selectedCount < list.length;
}

function openCceBulkApplyModal() {
    const visibleSelected = getFilteredCceRows().filter(f => cceSelectedRowIndices.has(f.idx));
    if (visibleSelected.length === 0) {
        showToast('일괄적용할 항목을 체크박스로 선택해 주세요.');
        return;
    }

    const countEl = document.getElementById('cce-bulk-selected-count');
    if (countEl) countEl.textContent = visibleSelected.length;

    const dueInput = document.getElementById('cce-bulk-due-date');
    const reqInput = document.getElementById('cce-bulk-action-request');
    if (dueInput) dueInput.value = '';
    if (reqInput) reqInput.value = '';

    const modal = document.getElementById('cce-bulk-apply-modal');
    if (modal) {
        modal.classList.add('active');
        setTimeout(() => { if (dueInput) dueInput.focus(); }, 50);
    }
}

function closeCceBulkApplyModal() {
    const modal = document.getElementById('cce-bulk-apply-modal');
    if (modal) modal.classList.remove('active');
}

function confirmCceBulkApply() {
    const visibleSelected = getFilteredCceRows().filter(f => cceSelectedRowIndices.has(f.idx));
    if (visibleSelected.length === 0) {
        closeCceBulkApplyModal();
        return;
    }

    const dueVal = (document.getElementById('cce-bulk-due-date')?.value || '').trim();
    const reqVal = (document.getElementById('cce-bulk-action-request')?.value || '').trim();

    if (!dueVal && !reqVal) {
        alert('조치 기한 또는 조치 요청 중 하나 이상을 입력해 주세요.');
        return;
    }

    visibleSelected.forEach(({ idx }) => {
        if (!cceRowsData[idx]) return;
        if (dueVal) cceRowsData[idx].dueDate = dueVal;
        if (reqVal) cceRowsData[idx].actionRequest = reqVal;
    });

    saveCceCreateData();
    cceSelectedRowIndices.clear();
    lastCheckedCceDisplayIdx = -1;
    renderCceCreateTable();
    closeCceBulkApplyModal();
    showToast(`${visibleSelected.length}건에 일괄 적용되었습니다.`);
}

function normalizeDateForInput(val) {
    if (!val) return '';
    const str = String(val).trim();
    const m = str.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
    if (!m) return '';
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
}

function updateCceField(rowIndex, field, value, needRerender) {
    if (!cceRowsData[rowIndex]) return;
    if ((cceRowsData[rowIndex][field] || '') === value) return;
    cceRowsData[rowIndex][field] = value;

    // 조치결과 변경 시 현재결과 자동 연동 (양호/N/A/예외 선택 시)
    if (field === 'actionResult' && ['양호', 'N/A', '예외'].includes(value)) {
        cceRowsData[rowIndex].currentResult = value;
    }

    saveCceCreateData();
    if (field === 'system' || field === 'detail') {
        refreshCceCreateFilterOptions();
    }
    if (needRerender) {
        renderCceCreateTable();
    }
}

function updateCceCreateStats(rows) {
    const total = rows.length;
    let good = 0, vuln = 0, na = 0;
    rows.forEach(r => {
        const res = (r.currentResult || r.actionResult || '').trim();
        if (res === '양호') good++;
        else if (res === '취약' || res === '-' || res === '') vuln++;
        else na++;
    });
    const denom = total - na;
    const rate = denom > 0 ? Math.round((good / denom) * 100) : (total > 0 ? 100 : 0);

    const setEl = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setEl('cce-stat-total', total);
    setEl('cce-stat-good', good);
    setEl('cce-stat-vuln', vuln);
    setEl('cce-stat-na', na);
    setEl('cce-stat-rate', `${rate}%`);
}

function renderCceLongTextPreview(val, placeholder = '내용 입력...') {
    const text = String(val || '').trim();
    if (!text) {
        return `<span class="cce-longtext-placeholder">${escapeHtmlText(placeholder)}</span>`;
    }
    const firstLine = text.split(/\r?\n/).find(line => line.trim() !== '') || text;
    return escapeHtmlText(firstLine);
}

function openCceDetailModal(rowIndex, field, title) {
    const row = cceRowsData[rowIndex];
    if (!row) return;
    cceModalContext = { rowIndex, field };
    document.getElementById('cce-detail-modal-title').innerHTML =
        `<i class="fas fa-file-alt"></i> [${escapeHtmlText(row.itemCode || '미지정')}] ${escapeHtmlText(title)}`;
    const ta = document.getElementById('cce-detail-modal-textarea');
    ta.value = row[field] || '';
    ta.readOnly = (typeof isLocked !== 'undefined' && isLocked);
    const modal = document.getElementById('cce-detail-modal');
    if (modal) modal.classList.add('active');
}

function closeCceDetailModal() {
    const modal = document.getElementById('cce-detail-modal');
    if (modal) modal.classList.remove('active');
}

function saveCceDetailModal() {
    const { rowIndex, field } = cceModalContext;
    if (rowIndex >= 0 && cceRowsData[rowIndex]) {
        cceRowsData[rowIndex][field] = document.getElementById('cce-detail-modal-textarea').value;
        saveCceCreateData();
        renderCceCreateTable();
        showToast('상세 내용이 반영되었습니다.');
    }
    closeCceDetailModal();
}

// ==========================================
// === 엑셀 양식 다운로드 / 업로드 / 저장 ===
// ==========================================

function triggerCceUpload(mode) {
    cceUploadMode = mode;
    const input = document.getElementById('excel-upload-cce');
    if (input) {
        input.value = '';
        input.click();
    }
}

async function downloadCceTemplate() {
    if (typeof ExcelJS === 'undefined') {
        showToast('ExcelJS 라이브러리가 로드되지 않았습니다.');
        return;
    }
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('항목');

    ws.addRow(CCE_EXCEL_HEADERS);
    ws.addRow([
        'A시스템', 'AUDIT', 'linux', 'Web', 'Tomcat', '', '상',
        'WST-001', '보안관리', '웹 서비스 경로 설정 적절성', '취약', '-', '취약',
        '【진단기준】\n◆ 양호 : 웹 서비스 경로 중 불필요한 경로가 존재하지 않을 경우\n◆ 취약 : 불필요한 경로가 존재하는 경우',
        '[취약점현황]\nAppBase 기본 경로 설정됨',
        '【조치방법】\n1. server.xml appBase 경로 분리 설정',
        '2026-11-30', '', ''
    ]);

    styleCceWorksheet(ws, CCE_EXCEL_HEADERS.length, CCE_EXCEL_COL_WIDTHS);

    const buf = await wb.xlsx.writeBuffer();
    downloadExcelBuffer(buf, `CCE_작성_양식_${currentCcePageName || getLocalDateStr()}.xlsx`);
    showToast('CCE 양식을 다운로드했습니다.');
}

async function handleCceExcelUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    if (typeof ExcelJS === 'undefined') {
        showToast('ExcelJS 라이브러리가 로드되지 않았습니다.');
        return;
    }

    try {
        const buffer = await file.arrayBuffer();
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(buffer);

        const ws = wb.getWorksheet('항목') || wb.worksheets[0];
        if (!ws) {
            showToast('유효한 시트를 찾을 수 없습니다.');
            return;
        }

        // 헤더 행 탐색
        let headerRowIdx = 1;
        const colMap = {};
        for (let r = 1; r <= Math.min(5, ws.rowCount); r++) {
            const row = ws.getRow(r);
            const texts = [];
            row.eachCell((cell, colNum) => {
                const t = String(getCellValue(cell) || '').replace(/\s+/g, '').trim();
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
                    const val = getCellValue(row.getCell(colMap[key]));
                    return val !== undefined && val !== null ? String(val).trim() : '';
                }
            }
            return '';
        };

        const imported = [];
        for (let r = headerRowIdx + 1; r <= ws.rowCount; r++) {
            const row = ws.getRow(r);
            const system = getCol(row, '정보보호시스템', '솔루션명');
            const itemCode = getCol(row, '항목코드');
            const itemName = getCol(row, '항목명');

            if (!system && !itemCode && !itemName) continue;

            const rawDue = getCol(row, '조치 기한', '조치기한');
            imported.push(createEmptyCceRow({
                system,
                detail: getCol(row, '세부내역'),
                os: getCol(row, 'OS'),
                type: getCol(row, '유형'),
                target: getCol(row, '진단대상'),
                tag: getCol(row, '태그명'),
                risk: getCol(row, '위험도') || '중',
                itemCode,
                category: getCol(row, '분류명'),
                itemName,
                diagResult: getCol(row, '진단결과') || '취약',
                actionResult: getCol(row, '조치결과') || '-',
                currentResult: getCol(row, '현재결과') || getCol(row, '진단결과') || '취약',
                criteria: getCol(row, '진단 기준', '진단기준'),
                status: getCol(row, '진단현황'),
                remediation: getCol(row, '조치방법'),
                dueDate: normalizeDateForInput(rawDue) || rawDue,
                actionRequest: getCol(row, '조치 요청', '조치요청'),
                approver: getCol(row, '결재 요청자', '결재요청자')
            }));
        }

        if (cceUploadMode === 'replace') {
            cceRowsData = imported;
        } else {
            // 정보보호시스템 + 세부내역 + 항목코드 기준 병합 업데이트 (엑셀 내역 순서 유지)
            const matchedOldIndices = new Set();
            const mergedInExcelOrder = imported.map(newRow => {
                const idx = cceRowsData.findIndex((old, oldIdx) =>
                    !matchedOldIndices.has(oldIdx) &&
                    old.itemCode && newRow.itemCode &&
                    old.itemCode === newRow.itemCode &&
                    (old.system || '') === (newRow.system || '') &&
                    (old.detail || '') === (newRow.detail || '')
                );
                if (idx >= 0) {
                    matchedOldIndices.add(idx);
                    return { ...cceRowsData[idx], ...newRow };
                }
                return newRow;
            });

            // 엑셀에 없는 기존 항목은 기존 순서대로 뒤에 유지
            const remainingOldRows = cceRowsData.filter((_, oldIdx) => !matchedOldIndices.has(oldIdx));
            cceRowsData = [...mergedInExcelOrder, ...remainingOldRows];
        }

        cceSelectedRowIndices.clear();
        lastCheckedCceDisplayIdx = -1;
        await saveCceCreateData();
        refreshCceCreateFilterOptions();
        renderCceCreateTable();
        showToast(`${imported.length}건의 CCE 데이터를 ${cceUploadMode === 'replace' ? '로드' : '병합'}했습니다.`);
    } catch (err) {
        console.error(err);
        showToast('엑셀 파일 처리 중 오류가 발생했습니다.');
    }
}

async function exportCceCreateExcel(exportAll = false) {
    if (typeof ExcelJS === 'undefined') {
        showToast('ExcelJS 라이브러리가 로드되지 않았습니다.');
        return;
    }

    const visibleCols = getVisibleCceColumns('create');
    if (visibleCols.length === 0) {
        showToast('표시할 컬럼을 1개 이상 선택해 주세요.');
        return;
    }

    const sysVal = exportAll ? 'ALL' : (document.getElementById('cce-filter-system')?.value || 'ALL');
    const detailVal = exportAll ? 'ALL' : (document.getElementById('cce-filter-detail')?.value || 'ALL');
    const targetRows = exportAll ? cceRowsData : getFilteredCceRows().map(f => f.row);

    if (targetRows.length === 0) {
        showToast('저장할 데이터가 없습니다.');
        return;
    }

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('항목');
    ws.addRow(visibleCols.map(c => c.label));

    targetRows.forEach(r => {
        ws.addRow(visibleCols.map(c => getCceRowFieldValue(r, c.key)));
    });

    styleCceWorksheet(ws, visibleCols.length, visibleCols.map(c => c.width));

    const filename = buildCceFilteredFilename('CCE_작성', currentCcePageName, sysVal, detailVal) + '.xlsx';
    const buf = await wb.xlsx.writeBuffer();
    downloadExcelBuffer(buf, filename);
    showToast(`엑셀 저장 완료: ${filename}`);
}

function styleCceWorksheet(ws, colCount, colWidths = []) {
    const headerRow = ws.getRow(1);
    headerRow.height = 24;
    headerRow.eachCell(cell => {
        cell.font = { name: '맑은 고딕', bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.border = {
            top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
        };
    });

    for (let r = 2; r <= ws.rowCount; r++) {
        const row = ws.getRow(r);
        row.eachCell({ includeEmpty: true }, (cell, c) => {
            if (c > colCount) return;
            cell.alignment = { vertical: 'middle', wrapText: false };
            cell.border = {
                top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
            };
        });
    }

    for (let c = 1; c <= colCount; c++) {
        ws.getColumn(c).width = colWidths[c - 1] || 15;
    }
}

function downloadExcelBuffer(buffer, filename) {
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// ==========================================
// === 출력 (가로 인쇄 + 페이지 번호 + 파일명) ===
// ==========================================

function printCceCreate() {
    const visibleCols = getVisibleCceColumns('create');
    if (visibleCols.length === 0) {
        showToast('출력할 컬럼을 1개 이상 선택해 주세요.');
        return;
    }

    const sysVal = document.getElementById('cce-filter-system')?.value || 'ALL';
    const detailVal = document.getElementById('cce-filter-detail')?.value || 'ALL';
    const filtered = getFilteredCceRows().map(f => f.row);

    if (filtered.length === 0) {
        showToast('출력할 데이터가 없습니다.');
        return;
    }

    const printTitle = buildCceFilteredFilename('CCE_작성', currentCcePageName, sysVal, detailVal);
    const hasLongText = visibleCols.some(c => c.longText);
    const rowsPerPage = hasLongText ? 6 : 25;
    const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));

    const container = document.getElementById('cce-print-container');
    container.innerHTML = '';

    const filterDesc = [
        `월: ${currentCcePageName}`,
        `정보보호시스템: ${sysVal === 'ALL' ? '전체' : sysVal}`,
        `세부내역: ${detailVal === 'ALL' ? '전체' : detailVal}`
    ].join('  |  ');

    const headerCellsHtml = '<th>No</th>' + visibleCols.map(c => `<th>${escapeHtmlText(c.label)}</th>`).join('');
    const tableClass = hasLongText ? 'cce-print-table cce-print-table-dense' : 'cce-print-table';

    for (let p = 0; p < totalPages; p++) {
        const chunk = filtered.slice(p * rowsPerPage, (p + 1) * rowsPerPage);
        const rowsHtml = chunk.map((r, i) => {
            const cellsHtml = visibleCols.map(c => {
                const val = escapeHtmlText(getCceRowFieldValue(r, c.key));
                const alignStyle = c.align === 'center' ? 'text-align:center;' : '';
                const cls = c.longText ? ' class="cce-print-longtext"' : '';
                return `<td${cls} style="${alignStyle}">${val}</td>`;
            }).join('');
            return `<tr><td style="text-align:center;">${p * rowsPerPage + i + 1}</td>${cellsHtml}</tr>`;
        }).join('');

        container.innerHTML += `
            <div class="cce-print-page ${p < totalPages - 1 ? 'page-break' : ''}">
                <div class="cce-print-header">
                    <h2>CCE 보안 취약점 점검 작성표</h2>
                    <div class="cce-print-meta">${escapeHtmlText(filterDesc)}</div>
                </div>
                <table class="${tableClass}">
                    <thead><tr>${headerCellsHtml}</tr></thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
                <div class="cce-print-footer">페이지 ${p + 1} / ${totalPages}</div>
            </div>
        `;
    }

    executeCcePrintWithTitle(printTitle);
}

function executeCcePrintWithTitle(printTitle) {
    const originalTitle = document.title;
    document.title = printTitle;
    document.body.classList.add('cce-custom-printing');

    const cleanup = () => {
        document.body.classList.remove('cce-custom-printing');
        document.title = originalTitle;
        window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
}

// ==========================================
// === 자료취합(연락처/기본시스템) 기준 정렬 순서 ===
// ==========================================
let cceSystemOrderMap = new Map();
let cceDetailOrderBySysMap = new Map();
let cceDetailOrderGlobalMap = new Map();

async function loadCceBaseSystemOrder() {
    cceSystemOrderMap = new Map();
    cceDetailOrderBySysMap = new Map();
    cceDetailOrderGlobalMap = new Map();

    const baseList = [];
    try {
        const cm = await getFromDB('tables', 'contact_manager');
        if (cm && Array.isArray(cm.data) && cm.data.length > 0) {
            cm.data.forEach(item => {
                const sys = stripHTML(item.c2 || '').trim();
                const detail = stripHTML(item.c3 || '').trim();
                if (sys || detail) baseList.push([sys, detail]);
            });
        }
    } catch (e) {
        console.warn('contact_manager 로드 실패, 기본 목록 사용:', e);
    }

    if (baseList.length === 0 && typeof FIXED_16_SYSTEMS !== 'undefined') {
        FIXED_16_SYSTEMS.forEach(sys => {
            baseList.push([(sys[1] || '').trim(), (sys[2] || '').trim()]);
        });
    }

    baseList.forEach(([sys, detail], idx) => {
        if (sys && !cceSystemOrderMap.has(sys)) {
            cceSystemOrderMap.set(sys, idx);
        }
        if (detail) {
            const key = `${sys}||${detail}`;
            if (!cceDetailOrderBySysMap.has(key)) cceDetailOrderBySysMap.set(key, idx);
            if (!cceDetailOrderGlobalMap.has(detail)) cceDetailOrderGlobalMap.set(detail, idx);
        }
    });

    // 시스템 자동완성 datalist도 동일 순서로 갱신
    const datalist = document.getElementById('cce-system-datalist');
    if (datalist) {
        const orderedSystems = Array.from(cceSystemOrderMap.keys());
        datalist.innerHTML = orderedSystems.map(s => `<option value="${escapeHtmlText(s)}"></option>`).join('');
    }
}

function getCceSystemRank(sysName) {
    const key = (sysName || '').trim();
    return cceSystemOrderMap.has(key) ? cceSystemOrderMap.get(key) : Number.MAX_SAFE_INTEGER;
}

function getCceDetailRank(detailName, sysName = 'ALL') {
    const d = (detailName || '').trim();
    if (sysName && sysName !== 'ALL') {
        const pairKey = `${sysName.trim()}||${d}`;
        if (cceDetailOrderBySysMap.has(pairKey)) return cceDetailOrderBySysMap.get(pairKey);
    }
    return cceDetailOrderGlobalMap.has(d) ? cceDetailOrderGlobalMap.get(d) : Number.MAX_SAFE_INTEGER;
}

function sortCceSystemsByBaseOrder(systems) {
    return [...systems].sort((a, b) => {
        const ra = getCceSystemRank(a);
        const rb = getCceSystemRank(b);
        if (ra !== rb) return ra - rb;
        return a.localeCompare(b, 'ko', { numeric: true });
    });
}

function sortCceDetailsByBaseOrder(details, sysName = 'ALL') {
    return [...details].sort((a, b) => {
        const ra = getCceDetailRank(a, sysName);
        const rb = getCceDetailRank(b, sysName);
        if (ra !== rb) return ra - rb;
        return a.localeCompare(b, 'ko', { numeric: true });
    });
}

// ==========================================
// === 컬럼 선택 표시 기능 (CCE 작성 / CCE 집계 공통) ===
// ==========================================
const CCE_COL_CONFIGS = {
    create: {
        tableId: 'cce-create-table',
        panelId: 'cce-col-picker-create',
        storageKey: 'cce_col_hidden_create_v2',
        // 1-based nth-child index matching cce-create-table thead (1: 체크박스, 2: No)
        columns: [
            { idx: 3, key: 'system', label: '정보보호시스템', width: 16, align: 'left', core: true },
            { idx: 4, key: 'detail', label: '세부내역', width: 14, align: 'left', core: true },
            { idx: 5, key: 'os', label: 'OS', width: 10, align: 'center', core: true },
            { idx: 6, key: 'type', label: '유형', width: 10, align: 'center', core: true },
            { idx: 7, key: 'target', label: '진단대상', width: 14, align: 'left', core: true },
            { idx: 8, key: 'tag', label: '태그명', width: 12, align: 'left', core: false },
            { idx: 9, key: 'risk', label: '위험도', width: 9, align: 'center', core: true },
            { idx: 10, key: 'itemCode', label: '항목코드', width: 13, align: 'center', core: true },
            { idx: 11, key: 'category', label: '분류명', width: 14, align: 'left', core: false },
            { idx: 12, key: 'itemName', label: '항목명', width: 28, align: 'left', core: true },
            { idx: 13, key: 'diagResult', label: '진단결과', width: 11, align: 'center', core: false },
            { idx: 14, key: 'actionResult', label: '조치결과', width: 11, align: 'center', core: true },
            { idx: 15, key: 'currentResult', label: '현재결과', width: 11, align: 'center', core: true },
            { idx: 16, key: 'criteria', label: '진단 기준', width: 42, align: 'left', longText: true, core: false },
            { idx: 17, key: 'status', label: '진단현황', width: 42, align: 'left', longText: true, core: false },
            { idx: 18, key: 'remediation', label: '조치방법', width: 42, align: 'left', longText: true, core: false },
            { idx: 19, key: 'dueDate', label: '조치 기한', width: 14, align: 'center', core: true },
            { idx: 20, key: 'actionRequest', label: '조치 요청', width: 14, align: 'left', core: false },
            { idx: 21, key: 'approver', label: '결재 요청자', width: 14, align: 'left', core: false }
        ]
    },
    agg: {
        tableId: 'cce-agg-table',
        panelId: 'cce-col-picker-agg',
        storageKey: 'cce_col_hidden_agg_v1',
        columns: [
            { idx: 2, key: 'system', label: '정보보호시스템', width: 16, align: 'left', core: true },
            { idx: 3, key: 'detail', label: '세부내역', width: 14, align: 'left', core: true },
            { idx: 4, key: 'os', label: 'OS', width: 10, align: 'center', core: true },
            { idx: 5, key: 'type', label: '유형', width: 10, align: 'center', core: true },
            { idx: 6, key: 'target', label: '진단대상', width: 14, align: 'left', core: true },
            { idx: 7, key: 'risk', label: '위험도', width: 9, align: 'center', core: true },
            { idx: 8, key: 'itemCode', label: '항목코드', width: 13, align: 'center', core: true },
            { idx: 9, key: 'category', label: '분류명', width: 14, align: 'left', core: false },
            { idx: 10, key: 'itemName', label: '항목명', width: 30, align: 'left', core: true },
            { idx: 11, key: 'actionResult', label: '조치결과', width: 12, align: 'center', core: true },
            { idx: 12, key: 'dueDate', label: '조치기한', width: 14, align: 'center', core: true }
        ]
    }
};

function getVisibleCceColumns(type) {
    const cfg = CCE_COL_CONFIGS[type];
    if (!cfg) return [];
    const hiddenSet = new Set(getCceHiddenCols(type));
    return cfg.columns.filter(c => !hiddenSet.has(c.idx));
}

function getCceRowFieldValue(row, key) {
    if (!row) return '';
    if (key === 'system') return (row.system || row.solution || '').trim();
    if (key === 'actionResult') return row.actionResult || '-';
    return row[key] !== undefined && row[key] !== null ? String(row[key]) : '';
}

function getCceHiddenCols(type) {
    const cfg = CCE_COL_CONFIGS[type];
    if (!cfg) return [];
    try {
        const raw = localStorage.getItem(cfg.storageKey);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function saveCceHiddenCols(type, hiddenArr) {
    const cfg = CCE_COL_CONFIGS[type];
    if (!cfg) return;
    try {
        localStorage.setItem(cfg.storageKey, JSON.stringify(hiddenArr));
    } catch {}
}

function applyAllCceColumnVisibility() {
    let styleEl = document.getElementById('cce-col-vis-style');
    if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'cce-col-vis-style';
        document.head.appendChild(styleEl);
    }

    const rules = [];
    Object.keys(CCE_COL_CONFIGS).forEach(type => {
        const cfg = CCE_COL_CONFIGS[type];
        const hidden = getCceHiddenCols(type);
        hidden.forEach(colIdx => {
            rules.push(
                `#${cfg.tableId} thead th:nth-child(${colIdx}), ` +
                `#${cfg.tableId} tbody tr:not(.cce-empty-row) td:nth-child(${colIdx}) { display: none !important; }`
            );
        });
    });

    styleEl.textContent = rules.join('\n');
    if (typeof recalcCceTableWidth === 'function') {
        recalcCceTableWidth('cce-create-table');
        recalcCceTableWidth('cce-agg-table');
    }
    setTimeout(syncTopScrollWidth, 30);
}

function renderCceColPickerPanel(type) {
    const cfg = CCE_COL_CONFIGS[type];
    const panel = document.getElementById(cfg.panelId);
    if (!panel) return;

    const hiddenSet = new Set(getCceHiddenCols(type));
    const itemsHtml = cfg.columns.map(col => `
        <label class="cce-col-picker-item">
            <input type="checkbox" ${hiddenSet.has(col.idx) ? '' : 'checked'} onchange="onCceColCheckboxChange('${type}', ${col.idx}, this.checked)">
            <span>${escapeHtmlText(col.label)}</span>
        </label>
    `).join('');

    panel.innerHTML = `
        <div class="cce-col-picker-header">
            <span>표시할 컬럼 선택</span>
            <div class="cce-col-picker-actions">
                <button type="button" onclick="setCceColPreset('${type}', 'all')">전체</button>
                <button type="button" onclick="setCceColPreset('${type}', 'core')">핵심만</button>
            </div>
        </div>
        <div class="cce-col-picker-list">${itemsHtml}</div>
    `;
}

function toggleCceColPicker(type, event) {
    if (event) event.stopPropagation();
    const cfg = CCE_COL_CONFIGS[type];
    const panel = document.getElementById(cfg.panelId);
    if (!panel) return;

    // 다른 열려 있는 패널 닫기
    Object.keys(CCE_COL_CONFIGS).forEach(k => {
        if (k !== type) {
            const other = document.getElementById(CCE_COL_CONFIGS[k].panelId);
            if (other) other.style.display = 'none';
        }
    });

    const isOpen = panel.style.display === 'block';
    if (isOpen) {
        panel.style.display = 'none';
    } else {
        renderCceColPickerPanel(type);
        panel.style.display = 'block';
    }
}

function onCceColCheckboxChange(type, colIdx, isVisible) {
    const hidden = new Set(getCceHiddenCols(type));
    if (isVisible) hidden.delete(colIdx);
    else hidden.add(colIdx);
    saveCceHiddenCols(type, Array.from(hidden));
    applyAllCceColumnVisibility();
}

function setCceColPreset(type, mode) {
    const cfg = CCE_COL_CONFIGS[type];
    if (!cfg) return;
    let hidden = [];
    if (mode === 'core') {
        hidden = cfg.columns.filter(c => !c.core).map(c => c.idx);
    }
    saveCceHiddenCols(type, hidden);
    renderCceColPickerPanel(type);
    applyAllCceColumnVisibility();
}

document.addEventListener('click', (e) => {
    if (!e.target.closest('.cce-col-picker-wrap')) {
        Object.keys(CCE_COL_CONFIGS).forEach(k => {
            const panel = document.getElementById(CCE_COL_CONFIGS[k].panelId);
            if (panel) panel.style.display = 'none';
        });
    }
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeCceDetailModal();
        closeCcePageCreateModal();
        closeCcePageManagerModal();
        closeCceBulkApplyModal();
    }
});