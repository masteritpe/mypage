// ==========================================
// === CCE 변환 (원본 <-> 작성용 컬럼 변환 및 매핑 환경설정) ===
// ==========================================

const CCE_MAPPING_DB_ID = 'cce_convert_mapping';

const DEFAULT_CCE_MAPPINGS = [
    { solution: '취약점이력관리', system: '인프라 취약점 관리(CCE)', detail: 'SolidStep' },
    { solution: '문서반출시스템(SPASS)', system: '문서반출시스템', detail: 'SPASS' },
    { solution: '리눅스백신', system: '서버용 백신(Linux)', detail: 'Deep Security' },
    { solution: '암호키관리시스템(KMS)', system: '암호화 키관리시스템', detail: 'KMS' },
    { solution: '컴플라이언스 통합 관리(S-COM)', system: '컴플라이언스 통합관리', detail: 'Terapod Coms' },
    { solution: '웹쉘모니터링', system: '웹쉘 탐지시스템', detail: 'ShellCop' },
    { solution: '이상징후시스템', system: '이상징후탐지시스템', detail: 'Splunk' },
    { solution: 'AD감사', system: 'AD Audit', detail: 'Change Audito' },
    { solution: 'DB접근통제', system: 'DB 접근제어', detail: 'ChakraMax' },
    { solution: '개인정보보호', system: '서버 개인정보 검색', detail: 'Server-i' },
    { solution: '서버매체통제', system: '서버 매체보안', detail: 'Endpoint Protector' }
];

let cceConvertMappings = DEFAULT_CCE_MAPPINGS.map(m => ({ ...m }));
let cceConvertOrigFile = null;
let cceConvertWorkFile = null;

function normalizeCceKey(str) {
    return String(str || '').replace(/\s+/g, '').trim().toLowerCase();
}

function escapeCceAttr(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function getCceConvertCellValue(cell) {
    if (!cell || cell.value === null || cell.value === undefined) return '';
    const val = cell.value;
    if (typeof val === 'object') {
        if (val.richText) return String(val.richText.map(rt => rt.text).join('')).trim();
        if (val.result !== undefined) return String(val.result).trim();
        if (val instanceof Date) {
            const y = val.getFullYear();
            const m = String(val.getMonth() + 1).padStart(2, '0');
            const d = String(val.getDate()).padStart(2, '0');
            return `${y}-${m}-${d}`;
        }
        if (val.text) return String(val.text).trim();
        return String(val).trim();
    }
    return String(val).trim();
}

async function loadCceConvertMappings() {
    try {
        const record = await getFromDB('tables', CCE_MAPPING_DB_ID);
        if (record && Array.isArray(record.mappings) && record.mappings.length > 0) {
            cceConvertMappings = record.mappings.map(m => ({
                solution: String(m.solution || '').trim(),
                system: String(m.system || '').trim(),
                detail: String(m.detail || '').trim()
            }));
        } else {
            cceConvertMappings = DEFAULT_CCE_MAPPINGS.map(m => ({ ...m }));
            await saveCceConvertMappingsToDB();
        }
    } catch (e) {
        console.warn('CCE 매핑 로드 실패, 기본값 사용:', e);
        cceConvertMappings = DEFAULT_CCE_MAPPINGS.map(m => ({ ...m }));
    }
}

async function saveCceConvertMappingsToDB() {
    await saveToDB('tables', {
        id: CCE_MAPPING_DB_ID,
        mappings: cceConvertMappings
    });
}

// === 환경설정 모달 ===
function openCceMappingModal() {
    renderCceMappingTable(cceConvertMappings);
    const modal = document.getElementById('cce-mapping-modal');
    if (modal) modal.classList.add('active');
}

function closeCceMappingModal() {
    const modal = document.getElementById('cce-mapping-modal');
    if (modal) modal.classList.remove('active');
}

function createCceMappingRowHtml(item = { solution: '', system: '', detail: '' }) {
    return `
        <tr>
            <td><input type="text" class="cce-mapping-input cce-map-solution" value="${escapeCceAttr(item.solution)}" placeholder="원본 솔루션명"></td>
            <td><input type="text" class="cce-mapping-input cce-map-system" value="${escapeCceAttr(item.system)}" placeholder="정보보호시스템"></td>
            <td><input type="text" class="cce-mapping-input cce-map-detail" value="${escapeCceAttr(item.detail)}" placeholder="세부내역"></td>
            <td style="text-align:center;">
                <button type="button" class="btn btn-danger" onclick="this.closest('tr').remove()" style="height:28px; padding:0 8px; font-size:12px;" title="행 삭제">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        </tr>
    `;
}

function renderCceMappingTable(list) {
    const tbody = document.getElementById('cce-mapping-tbody');
    if (!tbody) return;
    tbody.innerHTML = list.map(item => createCceMappingRowHtml(item)).join('');
}

function addCceMappingRow() {
    const tbody = document.getElementById('cce-mapping-tbody');
    if (!tbody) return;
    tbody.insertAdjacentHTML('beforeend', createCceMappingRowHtml());
    const lastInput = tbody.querySelector('tr:last-child .cce-map-solution');
    if (lastInput) lastInput.focus();
}

function resetDefaultCceMappings() {
    if (!confirm('매핑 테이블을 기본값으로 복원하시겠습니까?')) return;
    renderCceMappingTable(DEFAULT_CCE_MAPPINGS);
    showToast('기본 매핑 목록을 불러왔습니다. 저장 버튼을 눌러 적용하세요.');
}

async function saveCceMappingModal() {
    const tbody = document.getElementById('cce-mapping-tbody');
    if (!tbody) return;

    const nextMappings = [];
    tbody.querySelectorAll('tr').forEach(tr => {
        const solution = (tr.querySelector('.cce-map-solution')?.value || '').trim();
        const system = (tr.querySelector('.cce-map-system')?.value || '').trim();
        const detail = (tr.querySelector('.cce-map-detail')?.value || '').trim();
        if (solution || system || detail) {
            nextMappings.push({ solution, system, detail });
        }
    });

    cceConvertMappings = nextMappings;
    await saveCceConvertMappingsToDB();
    closeCceMappingModal();
    showToast(`매핑 기준 ${cceConvertMappings.length}건이 저장되었습니다.`);
}

// === 파일 선택 핸들러 ===
function onCceConvertFileSelect(type, event) {
    const file = event.target.files[0];
    if (!file) return;

    if (type === 'orig') {
        cceConvertOrigFile = file;
        const label = document.getElementById('cce-convert-orig-filename');
        if (label) {
            label.textContent = file.name;
            label.style.color = 'var(--primary)';
            label.style.fontWeight = '700';
        }
    } else {
        cceConvertWorkFile = file;
        const label = document.getElementById('cce-convert-work-filename');
        if (label) {
            label.textContent = file.name;
            label.style.color = 'var(--primary)';
            label.style.fontWeight = '700';
        }
    }
}

// === 매핑 조회 헬퍼 ===
function findMappingBySolution(solutionVal) {
    const raw = String(solutionVal || '').trim();
    if (!raw) return null;
    const exact = cceConvertMappings.find(m => m.solution === raw);
    if (exact) return exact;
    const norm = normalizeCceKey(raw);
    return cceConvertMappings.find(m => normalizeCceKey(m.solution) === norm) || null;
}

function findMappingBySystemDetail(systemVal, detailVal) {
    const sysRaw = String(systemVal || '').trim();
    const detRaw = String(detailVal || '').trim();
    const sysNorm = normalizeCceKey(sysRaw);
    const detNorm = normalizeCceKey(detRaw);

    if (!sysNorm && !detNorm) return null;

    // 1순위: 정보보호시스템 + 세부내역 모두 일치
    let found = cceConvertMappings.find(m =>
        normalizeCceKey(m.system) === sysNorm && normalizeCceKey(m.detail) === detNorm
    );
    if (found) return found;

    // 2순위: 정보보호시스템 일치
    if (sysNorm) {
        found = cceConvertMappings.find(m => normalizeCceKey(m.system) === sysNorm);
        if (found) return found;
    }

    // 3순위: 세부내역 일치
    if (detNorm) {
        found = cceConvertMappings.find(m => normalizeCceKey(m.detail) === detNorm);
        if (found) return found;
    }

    return null;
}

// === 공통 엑셀 시트 로드 및 헤더 행 탐색 ===
async function readCceConvertWorkbook(file, targetHeaders) {
    const buffer = await file.arrayBuffer();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);

    const ws = wb.getWorksheet('항목') || wb.worksheets[0];
    if (!ws) throw new Error('유효한 워크시트를 찾을 수 없습니다.');

    let headerRowIdx = 1;
    let headers = [];
    const maxCol = ws.columnCount || 1;

    for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
        const row = ws.getRow(r);
        const rowVals = [];
        for (let c = 1; c <= maxCol; c++) {
            rowVals.push(getCceConvertCellValue(row.getCell(c)));
        }
        const normVals = rowVals.map(v => normalizeCceKey(v));
        if (targetHeaders.some(th => normVals.includes(normalizeCceKey(th)))) {
            headerRowIdx = r;
            headers = rowVals;
            break;
        }
    }

    if (headers.length === 0) {
        const firstRow = ws.getRow(1);
        for (let c = 1; c <= maxCol; c++) {
            headers.push(getCceConvertCellValue(firstRow.getCell(c)));
        }
    }

    // 끝부분 빈 헤더 제거
    let lastNonEmpty = headers.length;
    while (lastNonEmpty > 0 && !headers[lastNonEmpty - 1]) {
        lastNonEmpty--;
    }
    headers = headers.slice(0, lastNonEmpty);

    return { ws, headerRowIdx, headers };
}

// === 미리보기 렌더링 ===
function renderCceConvertPreview(title, headers, rows, totalCount, mappedCount, unmappedCount) {
    const section = document.getElementById('cce-convert-result-section');
    const titleEl = document.getElementById('cce-convert-result-title');
    const thead = document.getElementById('cce-convert-preview-thead');
    const tbody = document.getElementById('cce-convert-preview-tbody');

    if (!section || !thead || !tbody) return;

    section.style.display = 'block';
    if (titleEl) titleEl.textContent = title;
    document.getElementById('cce-convert-stat-total').textContent = totalCount;
    document.getElementById('cce-convert-stat-mapped').textContent = mappedCount;
    document.getElementById('cce-convert-stat-unmapped').textContent = unmappedCount;

    thead.innerHTML = `<tr><th style="width:52px;">No</th>${headers.map(h => `<th style="min-width:120px;">${escapeHtmlText(h)}</th>`).join('')}</tr>`;

    const previewLimit = 100;
    const slice = rows.slice(0, previewLimit);
    tbody.innerHTML = slice.map((r, idx) =>
        `<tr><td style="text-align:center;">${idx + 1}</td>${r.map(v => `<td title="${escapeCceAttr(v)}">${escapeHtmlText(v)}</td>`).join('')}</tr>`
    ).join('');

    if (rows.length > previewLimit) {
        tbody.insertAdjacentHTML('beforeend', `
            <tr>
                <td colspan="${headers.length + 1}" style="text-align:center; color:var(--text-sub); padding:10px;">
                    ... 외 ${rows.length - previewLimit}건은 다운로드된 엑셀 파일에서 확인할 수 있습니다.
                </td>
            </tr>
        `);
    }
}

// === 1. 원본 -> 작성용 변환 (솔루션명 -> 정보보호시스템, 세부내역) ===
async function convertCceOriginalToWork() {
    if (typeof ExcelJS === 'undefined') {
        showToast('ExcelJS 라이브러리가 로드되지 않았습니다.');
        return;
    }
    if (!cceConvertOrigFile) {
        showToast('먼저 원본 엑셀 파일을 선택해 주세요.');
        return;
    }

    try {
        const { ws, headerRowIdx, headers } = await readCceConvertWorkbook(cceConvertOrigFile, ['솔루션명']);
        const solIdx = headers.findIndex(h => normalizeCceKey(h) === normalizeCceKey('솔루션명'));

        if (solIdx === -1) {
            showToast('원본 파일에서 "솔루션명" 컬럼을 찾을 수 없습니다.');
            return;
        }

        const newHeaders = [];
        headers.forEach((h, i) => {
            if (i === solIdx) {
                newHeaders.push('정보보호시스템', '세부내역');
            } else {
                newHeaders.push(h);
            }
        });

        const convertedRows = [];
        let mappedCount = 0;
        let unmappedCount = 0;

        for (let r = headerRowIdx + 1; r <= ws.rowCount; r++) {
            const row = ws.getRow(r);
            const rawVals = headers.map((_, i) => getCceConvertCellValue(row.getCell(i + 1)));
            if (rawVals.every(v => !v)) continue;

            const solVal = rawVals[solIdx];
            const mapping = findMappingBySolution(solVal);
            let sysVal = solVal;
            let detVal = '';

            if (mapping) {
                sysVal = mapping.system;
                detVal = mapping.detail;
                mappedCount++;
            } else if (solVal) {
                unmappedCount++;
            }

            const outRow = [];
            rawVals.forEach((v, i) => {
                if (i === solIdx) {
                    outRow.push(sysVal, detVal);
                } else {
                    outRow.push(v);
                }
            });
            convertedRows.push(outRow);
        }

        const outWb = new ExcelJS.Workbook();
        const outWs = outWb.addWorksheet(ws.name || '항목');
        outWs.addRow(newHeaders);
        convertedRows.forEach(r => outWs.addRow(r));

        const colWidths = newHeaders.map(h => {
            const k = normalizeCceKey(h);
            if (k.includes('기준') || k.includes('현황') || k.includes('조치방법')) return 40;
            if (k.includes('항목명')) return 28;
            if (k.includes('정보보호시스템') || k.includes('세부내역')) return 20;
            return 14;
        });
        if (typeof styleCceWorksheet === 'function') {
            styleCceWorksheet(outWs, newHeaders.length, colWidths);
        }

        const baseName = cceConvertOrigFile.name.replace(/\.(xlsx|xls)$/i, '');
        const outFileName = `작성용_${baseName}.xlsx`;
        const buf = await outWb.xlsx.writeBuffer();
        downloadExcelBuffer(buf, outFileName);

        renderCceConvertPreview(
            `작성용 변환 결과 (${outFileName})`,
            newHeaders,
            convertedRows,
            convertedRows.length,
            mappedCount,
            unmappedCount
        );
        showToast(`작성용 엑셀 변환 완료 (${convertedRows.length}건)`);
    } catch (err) {
        console.error(err);
        showToast('작성용 변환 중 오류가 발생했습니다.');
    }
}

// === 2. 작성용 -> 원본 변환 (정보보호시스템, 세부내역 -> 솔루션명) ===
async function convertCceWorkToOriginal() {
    if (typeof ExcelJS === 'undefined') {
        showToast('ExcelJS 라이브러리가 로드되지 않았습니다.');
        return;
    }
    if (!cceConvertWorkFile) {
        showToast('먼저 변환(작성용) 엑셀 파일을 선택해 주세요.');
        return;
    }

    try {
        const { ws, headerRowIdx, headers } = await readCceConvertWorkbook(cceConvertWorkFile, ['정보보호시스템', '세부내역']);
        const sysIdx = headers.findIndex(h => normalizeCceKey(h) === normalizeCceKey('정보보호시스템'));
        const detIdx = headers.findIndex(h => normalizeCceKey(h) === normalizeCceKey('세부내역'));

        if (sysIdx === -1 && detIdx === -1) {
            showToast('파일에서 "정보보호시스템" 또는 "세부내역" 컬럼을 찾을 수 없습니다.');
            return;
        }

        const primaryIdx = sysIdx !== -1 ? sysIdx : detIdx;
        const newHeaders = [];
        headers.forEach((h, i) => {
            if (i === primaryIdx) {
                newHeaders.push('솔루션명');
            } else if (i === detIdx) {
                // 세부내역 컬럼은 솔루션명으로 통합되어 제거
            } else {
                newHeaders.push(h);
            }
        });

        const convertedRows = [];
        let mappedCount = 0;
        let unmappedCount = 0;

        for (let r = headerRowIdx + 1; r <= ws.rowCount; r++) {
            const row = ws.getRow(r);
            const rawVals = headers.map((_, i) => getCceConvertCellValue(row.getCell(i + 1)));
            if (rawVals.every(v => !v)) continue;

            const sysVal = sysIdx !== -1 ? rawVals[sysIdx] : '';
            const detVal = detIdx !== -1 ? rawVals[detIdx] : '';
            const mapping = findMappingBySystemDetail(sysVal, detVal);

            let solVal = sysVal || detVal;
            if (mapping) {
                solVal = mapping.solution;
                mappedCount++;
            } else if (sysVal || detVal) {
                unmappedCount++;
            }

            const outRow = [];
            rawVals.forEach((v, i) => {
                if (i === primaryIdx) {
                    outRow.push(solVal);
                } else if (i === detIdx) {
                    // 제외
                } else {
                    outRow.push(v);
                }
            });
            convertedRows.push(outRow);
        }

        const outWb = new ExcelJS.Workbook();
        const outWs = outWb.addWorksheet(ws.name || '항목');
        outWs.addRow(newHeaders);
        convertedRows.forEach(r => outWs.addRow(r));

        const colWidths = newHeaders.map(h => {
            const k = normalizeCceKey(h);
            if (k.includes('기준') || k.includes('현황') || k.includes('조치방법')) return 40;
            if (k.includes('항목명')) return 28;
            if (k.includes('솔루션명')) return 24;
            return 14;
        });
        if (typeof styleCceWorksheet === 'function') {
            styleCceWorksheet(outWs, newHeaders.length, colWidths);
        }

        const baseName = cceConvertWorkFile.name.replace(/\.(xlsx|xls)$/i, '').replace(/^작성용_/, '');
        const outFileName = `원본용_${baseName}.xlsx`;
        const buf = await outWb.xlsx.writeBuffer();
        downloadExcelBuffer(buf, outFileName);

        renderCceConvertPreview(
            `원본 변환 결과 (${outFileName})`,
            newHeaders,
            convertedRows,
            convertedRows.length,
            mappedCount,
            unmappedCount
        );
        showToast(`원본용 엑셀 변환 완료 (${convertedRows.length}건)`);
    } catch (err) {
        console.error(err);
        showToast('원본 변환 중 오류가 발생했습니다.');
    }
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeCceMappingModal();
    }
});
