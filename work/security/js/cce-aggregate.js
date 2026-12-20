// ==========================================
// === CCE 집계 (월별 집계, 필터, 엑셀 저장, 출력) ===
// ==========================================

const CCE_AGG_HEADERS = [
    '정보보호시스템', '세부내역', 'OS', '유형', '진단대상',
    '위험도', '항목코드', '분류명', '항목명', '조치결과', '조치기한'
];

const CCE_AGG_COL_WIDTHS = [16, 14, 10, 10, 14, 9, 13, 14, 30, 12, 14];

let cceAggPagesMap = {};

async function loadCceAggregateData() {
    const pages = await getAllCcePages();
    cceAggPagesMap = {};
    pages.forEach(p => {
        cceAggPagesMap[p.pageName] = Array.isArray(p.rows) ? p.rows : [];
    });

    const monthSel = document.getElementById('cce-agg-month-filter');
    if (!monthSel) return;

    const prevMonth = monthSel.value;
    monthSel.innerHTML = '';
    if (pages.length === 0) {
        monthSel.innerHTML = '<option value="">데이터 없음</option>';
        renderCceAggregateTable();
        return;
    }

    pages.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.pageName;
        opt.textContent = p.pageName;
        monthSel.appendChild(opt);
    });

    if (prevMonth && cceAggPagesMap[prevMonth]) {
        monthSel.value = prevMonth;
    } else if (currentCcePageName && cceAggPagesMap[currentCcePageName]) {
        monthSel.value = currentCcePageName;
    } else {
        monthSel.value = pages[pages.length - 1].pageName;
    }

    onCceAggMonthChange();
}

function onCceAggMonthChange() {
    const monthVal = document.getElementById('cce-agg-month-filter')?.value || '';
    const rows = cceAggPagesMap[monthVal] || [];

    const sysSel = document.getElementById('cce-agg-system-filter');
    const prevSys = sysSel?.value || 'ALL';
    const systems = sortCceSystemsByBaseOrder(
        [...new Set(rows.map(r => (r.system || r.solution || '').trim()).filter(Boolean))]
    );

    if (sysSel) {
        sysSel.innerHTML = '<option value="ALL">전체 시스템</option>';
        systems.forEach(s => {
            const opt = document.createElement('option');
            opt.value = s;
            opt.textContent = s;
            sysSel.appendChild(opt);
        });
        sysSel.value = systems.includes(prevSys) ? prevSys : 'ALL';
    }

    onCceAggSystemChange();
}

function onCceAggSystemChange() {
    const monthVal = document.getElementById('cce-agg-month-filter')?.value || '';
    const sysVal = document.getElementById('cce-agg-system-filter')?.value || 'ALL';
    const detailSel = document.getElementById('cce-agg-detail-filter');
    const rows = cceAggPagesMap[monthVal] || [];

    const prevDetail = detailSel?.value || 'ALL';
    const filtered = rows.filter(r => {
        const sys = (r.system || r.solution || '').trim();
        return sysVal === 'ALL' || sys === sysVal;
    });
    const details = sortCceDetailsByBaseOrder(
        [...new Set(filtered.map(r => (r.detail || '').trim()).filter(Boolean))],
        sysVal
    );

    if (detailSel) {
        detailSel.innerHTML = '<option value="ALL">전체 세부내역</option>';
        details.forEach(d => {
            const opt = document.createElement('option');
            opt.value = d;
            opt.textContent = d;
            detailSel.appendChild(opt);
        });
        detailSel.value = details.includes(prevDetail) ? prevDetail : 'ALL';
    }

    renderCceAggregateTable();
}

function getFilteredCceAggregateRows() {
    const monthVal = document.getElementById('cce-agg-month-filter')?.value || '';
    const sysVal = document.getElementById('cce-agg-system-filter')?.value || 'ALL';
    const detailVal = document.getElementById('cce-agg-detail-filter')?.value || 'ALL';
    const riskVal = document.getElementById('cce-agg-risk-filter')?.value || 'ALL';
    const resultVal = document.getElementById('cce-agg-result-filter')?.value || 'ALL';
    const keyword = (document.getElementById('cce-agg-keyword')?.value || '').trim().toLowerCase();

    const rows = cceAggPagesMap[monthVal] || [];
    return rows.filter(r => {
        const sys = (r.system || r.solution || '').trim();
        const detail = (r.detail || '').trim();
        const actionRes = (r.actionResult || '-').trim();

        if (sysVal !== 'ALL' && sys !== sysVal) return false;
        if (detailVal !== 'ALL' && detail !== detailVal) return false;
        if (riskVal !== 'ALL' && (r.risk || '').trim() !== riskVal) return false;
        if (resultVal !== 'ALL' && actionRes !== resultVal) return false;

        if (keyword) {
            const hay = [sys, detail, r.os, r.type, r.target, r.itemCode, r.category, r.itemName]
                .join(' ').toLowerCase();
            if (!hay.includes(keyword)) return false;
        }
        return true;
    }).sort((a, b) => {
        const sysA = (a.system || a.solution || '').trim();
        const sysB = (b.system || b.solution || '').trim();
        const rSysA = getCceSystemRank(sysA);
        const rSysB = getCceSystemRank(sysB);
        if (rSysA !== rSysB) return rSysA - rSysB;
        if (sysA !== sysB) return sysA.localeCompare(sysB, 'ko', { numeric: true });
        const detA = (a.detail || '').trim();
        const detB = (b.detail || '').trim();
        const rDetA = getCceDetailRank(detA, sysA);
        const rDetB = getCceDetailRank(detB, sysB);
        if (rDetA !== rDetB) return rDetA - rDetB;
        return detA.localeCompare(detB, 'ko', { numeric: true });
    });
}

function renderCceAggregateTable() {
    const tbody = document.getElementById('cce-agg-tbody');
    if (!tbody) return;

    const rows = getFilteredCceAggregateRows();
    updateCceAggregateStats(rows);

    if (rows.length === 0) {
        tbody.innerHTML = `<tr class="cce-empty-row"><td colspan="12" style="text-align:center; padding:32px; color:var(--text-sub);">집계할 CCE 데이터가 없습니다.</td></tr>`;
        setTimeout(syncTopScrollWidth, 30);
        return;
    }

    tbody.innerHTML = rows.map((r, idx) => {
        const sys = (r.system || r.solution || '').trim();
        const res = (r.actionResult || '-').trim();
        const isVuln = res === '취약' || res === '-' || res === '';
        return `
        <tr class="${isVuln ? 'unresolved' : ''}">
            <td style="text-align:center; font-weight:600;">${idx + 1}</td>
            <td>${escapeHtmlText(sys)}</td>
            <td>${escapeHtmlText(r.detail || '')}</td>
            <td style="text-align:center;">${escapeHtmlText(r.os || '')}</td>
            <td style="text-align:center;">${escapeHtmlText(r.type || '')}</td>
            <td>${escapeHtmlText(r.target || '')}</td>
            <td style="text-align:center;"><span class="cce-badge ${getCceRiskBadgeClass(r.risk)}">${escapeHtmlText(r.risk || '')}</span></td>
            <td style="text-align:center; font-variant-numeric:tabular-nums; font-weight:600;">${escapeHtmlText(r.itemCode || '')}</td>
            <td>${escapeHtmlText(r.category || '')}</td>
            <td>${escapeHtmlText(r.itemName || '')}</td>
            <td style="text-align:center;"><span class="cce-badge ${getCceResultBadgeClass(res)}">${escapeHtmlText(res)}</span></td>
            <td style="text-align:center;">${escapeHtmlText(r.dueDate || '')}</td>
        </tr>`;
    }).join('');

    setTimeout(syncTopScrollWidth, 30);
}

function updateCceAggregateStats(rows) {
    const total = rows.length;
    let good = 0, vuln = 0, na = 0;
    rows.forEach(r => {
        const res = (r.actionResult || '-').trim();
        if (res === '양호') good++;
        else if (res === 'N/A' || res === '예외') na++;
        else vuln++;
    });
    const denom = total - na;
    const rate = denom > 0 ? Math.round((good / denom) * 100) : (total > 0 ? 100 : 0);

    const setEl = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setEl('cce-agg-total', total);
    setEl('cce-agg-good', good);
    setEl('cce-agg-vuln', vuln);
    setEl('cce-agg-na', na);
    setEl('cce-agg-rate', `${rate}%`);
}

async function exportCceAggregateExcel() {
    if (typeof ExcelJS === 'undefined') {
        showToast('ExcelJS 라이브러리가 로드되지 않았습니다.');
        return;
    }

    const visibleCols = getVisibleCceColumns('agg');
    if (visibleCols.length === 0) {
        showToast('표시할 컬럼을 1개 이상 선택해 주세요.');
        return;
    }

    const monthVal = document.getElementById('cce-agg-month-filter')?.value || '';
    const sysVal = document.getElementById('cce-agg-system-filter')?.value || 'ALL';
    const detailVal = document.getElementById('cce-agg-detail-filter')?.value || 'ALL';
    const rows = getFilteredCceAggregateRows();

    if (rows.length === 0) {
        showToast('저장할 집계 데이터가 없습니다.');
        return;
    }

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('CCE집계');
    ws.addRow(visibleCols.map(c => c.label));

    rows.forEach(r => {
        ws.addRow(visibleCols.map(c => getCceRowFieldValue(r, c.key)));
    });

    styleCceWorksheet(ws, visibleCols.length, visibleCols.map(c => c.width));

    const filename = buildCceFilteredFilename('CCE_집계', monthVal, sysVal, detailVal) + '.xlsx';
    const buf = await wb.xlsx.writeBuffer();
    downloadExcelBuffer(buf, filename);
    showToast(`엑셀 저장 완료: ${filename}`);
}

function printCceAggregate() {
    const visibleCols = getVisibleCceColumns('agg');
    if (visibleCols.length === 0) {
        showToast('출력할 컬럼을 1개 이상 선택해 주세요.');
        return;
    }

    const monthVal = document.getElementById('cce-agg-month-filter')?.value || '';
    const sysVal = document.getElementById('cce-agg-system-filter')?.value || 'ALL';
    const detailVal = document.getElementById('cce-agg-detail-filter')?.value || 'ALL';
    const rows = getFilteredCceAggregateRows();

    if (rows.length === 0) {
        showToast('출력할 집계 데이터가 없습니다.');
        return;
    }

    const printTitle = buildCceFilteredFilename('CCE_집계', monthVal, sysVal, detailVal);
    const rowsPerPage = 25;
    const totalPages = Math.max(1, Math.ceil(rows.length / rowsPerPage));

    const container = document.getElementById('cce-print-container');
    container.innerHTML = '';

    const filterDesc = [
        `월: ${monthVal}`,
        `정보보호시스템: ${sysVal === 'ALL' ? '전체' : sysVal}`,
        `세부내역: ${detailVal === 'ALL' ? '전체' : detailVal}`
    ].join('  |  ');

    const headerCellsHtml = '<th>No</th>' + visibleCols.map(c => `<th>${escapeHtmlText(c.label)}</th>`).join('');

    for (let p = 0; p < totalPages; p++) {
        const chunk = rows.slice(p * rowsPerPage, (p + 1) * rowsPerPage);
        const rowsHtml = chunk.map((r, i) => {
            const cellsHtml = visibleCols.map(c => {
                const val = escapeHtmlText(getCceRowFieldValue(r, c.key));
                const alignStyle = c.align === 'center' ? 'text-align:center;' : '';
                return `<td style="${alignStyle}">${val}</td>`;
            }).join('');
            return `<tr><td style="text-align:center;">${p * rowsPerPage + i + 1}</td>${cellsHtml}</tr>`;
        }).join('');

        container.innerHTML += `
            <div class="cce-print-page ${p < totalPages - 1 ? 'page-break' : ''}">
                <div class="cce-print-header">
                    <h2>CCE 보안 취약점 조치 집계표</h2>
                    <div class="cce-print-meta">${escapeHtmlText(filterDesc)}</div>
                </div>
                <table class="cce-print-table">
                    <thead><tr>${headerCellsHtml}</tr></thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
                <div class="cce-print-footer">페이지 ${p + 1} / ${totalPages}</div>
            </div>
        `;
    }

    executeCcePrintWithTitle(printTitle);
}
