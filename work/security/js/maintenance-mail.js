    // ==========================================
    // === 메일 포맷 탭 전용 스크립트 ===
    // ==========================================
    let currentEditingMailRow = null;


    async function saveMailFormatData() {
        const tbody = document.getElementById('mail-format-tbody');
        if (!tbody) return;
        const rows = tbody.querySelectorAll('tr');
        const data = Array.from(rows).map(tr => {
            const tds = tr.querySelectorAll('td');
            if (tds.length >= 7) {
                const catInput = tds[1].querySelector('input');
                return {
                    no: getPlainTextFromCell(tds[0]),
                    category: catInput ? catInput.value.trim() : getPlainTextFromCell(tds[1]),
                    name: getPlainTextFromCell(tds[2]),
                    recipients: getPlainTextFromCell(tds[3]),
                    subject: getPlainTextFromCell(tds[4]),
                    body: getPlainTextFromCell(tds[5]),
                    note: getPlainTextFromCell(tds[6])
                };
            }
            return null;
        }).filter(Boolean);
        await saveToDB('tables', { id: 'mail_format', data: data });
    }

    function addMailFormatRow(rowData = null) {
        const tbody = document.getElementById('mail-format-tbody');
        const nextNo = String(tbody.querySelectorAll('tr').length + 1);
        const data = rowData || {
            no: nextNo,
            category: '',
            name: '',
            recipients: '',
            subject: '',
            body: '',
            note: ''
        };

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:center;">${escapeHtmlText(data.no || nextNo)}</td>
            <td style="text-align:center; padding:0;"><input type="text" list="mail-category-list" value="${escapeHtmlText(data.category || '').replace(/"/g, '"')}" spellcheck="false" style="width:100%; height:40px; border:1px solid transparent; text-align:center; background:transparent; font-family:inherit; font-size:14px; outline:none; border-radius:4px;" onfocus="this.style.background='#fff'; this.style.borderColor='var(--accent)';" onblur="this.style.background='transparent'; this.style.borderColor='transparent';"></td>
            <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:left; font-weight:600;">${escapeHtmlText(data.name || '')}</td>
            <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:left; white-space:pre-wrap;">${escapeHtmlText(data.recipients || '')}</td>
            <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:left; white-space:pre-wrap;">${escapeHtmlText(data.subject || '')}</td>
            <td class="editable-cell mail-body-cell" contenteditable="true" spellcheck="false">${escapeHtmlText(data.body || '')}</td>
            <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:left; white-space:pre-wrap;">${escapeHtmlText(data.note || '')}</td>
            <td style="text-align:center;" class="mail-ref-col">
                <button class="btn btn-secondary" style="height:28px; padding:0 10px; font-size:12px;" onclick="openMailFormatModal(this.closest('tr'), false)" title="메일 포맷 상세 보기 및 복사"><i class="fas fa-eye"></i> 참조</button>
            </td>
            <td style="text-align:center;" class="no-print">
                <button class="btn btn-danger" style="height:28px; padding:0 8px; font-size:13px;" onclick="this.closest('tr').remove(); saveMailFormatData(); updateMailFormatCategoryFilter(); filterMailFormatTable();"><i class="fas fa-trash"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
        applyLockState();
        updateMailFormatCategoryFilter();
        filterMailFormatTable();
    }

    function updateMailFormatCategoryFilter() {
        const filter = document.getElementById('mail-format-category-filter');
        if (!filter) return;
        const currentVal = filter.value;
        const catSet = new Set();

        document.querySelectorAll('#mail-format-tbody tr').forEach(tr => {
            const catInput = tr.cells[1] ? tr.cells[1].querySelector('input') : null;
            const cat = catInput ? catInput.value.trim() : getPlainTextFromCell(tr.cells[1]);
            if (cat) catSet.add(cat);
        });

        filter.innerHTML = '<option value="all">전체 분류</option>';
        Array.from(catSet).sort().forEach(cat => {
            const op = document.createElement('option');
            op.value = cat;
            op.textContent = cat;
            filter.appendChild(op);
        });
        filter.value = catSet.has(currentVal) ? currentVal : 'all';
    }

    function filterMailFormatTable() {
        const catFilter = document.getElementById('mail-format-category-filter');
        const searchInput = document.getElementById('mail-format-search');
        const catVal = catFilter ? catFilter.value : 'all';
        const keyword = searchInput ? searchInput.value.trim().toLowerCase() : '';

        let visibleCount = 0;
        document.querySelectorAll('#mail-format-tbody tr').forEach(tr => {
            const tds = tr.querySelectorAll('td');
            if (tds.length < 7) return;
            const catInput = tds[1].querySelector('input');
            const rowCat = catInput ? catInput.value.trim() : getPlainTextFromCell(tds[1]);

            const rowText = [
                getPlainTextFromCell(tds[0]),
                rowCat,
                getPlainTextFromCell(tds[2]),
                getPlainTextFromCell(tds[3]),
                getPlainTextFromCell(tds[4]),
                getPlainTextFromCell(tds[5]),
                getPlainTextFromCell(tds[6])
            ].join(' ').toLowerCase();

            const matchCat = (catVal === 'all' || rowCat === catVal);
            const matchKeyword = (!keyword || rowText.includes(keyword));
            const show = matchCat && matchKeyword;
            tr.style.display = show ? '' : 'none';
            if (show) visibleCount++;
        });

        const countEl = document.getElementById('mail-format-count');
        if (countEl) countEl.textContent = visibleCount;

        const subtitleEl = document.getElementById('print-subtitle-mail-format');
        if (subtitleEl) {
            subtitleEl.textContent = catVal === 'all'
                ? '취약점 점검 요청, 자료 요청 등 메일 발송 참조 양식'
                : `[${catVal}] 메일 발송 참조 양식`;
        }
    }

    function openMailFormatModal(tr, isNew = false) {
        currentEditingMailRow = isNew ? null : tr;

        const titleEl = document.getElementById('mail-format-modal-title');
        const catEl = document.getElementById('mf-modal-category');
        const nameEl = document.getElementById('mf-modal-name');
        const recEl = document.getElementById('mf-modal-recipients');
        const noteEl = document.getElementById('mf-modal-note');
        const subjEl = document.getElementById('mf-modal-subject');
        const bodyEl = document.getElementById('mf-modal-body');
        const saveBtn = document.getElementById('mf-modal-save-btn');

        if (isNew || !tr) {
            titleEl.innerHTML = '<i class="fas fa-plus"></i> 새 메일 포맷 등록';
            catEl.value = '';
            nameEl.value = '';
            recEl.value = '';
            noteEl.value = '';
            subjEl.value = '';
            bodyEl.value = '';
        } else {
            const tds = tr.querySelectorAll('td');
            const catInput = tds[1].querySelector('input');
            titleEl.innerHTML = isLocked
                ? '<i class="fas fa-envelope"></i> 메일 포맷 참조 (조회/복사)'
                : '<i class="fas fa-envelope"></i> 메일 포맷 상세 / 수정';
            catEl.value = catInput ? catInput.value.trim() : getPlainTextFromCell(tds[1]);
            nameEl.value = getPlainTextFromCell(tds[2]);
            recEl.value = getPlainTextFromCell(tds[3]);
            subjEl.value = getPlainTextFromCell(tds[4]);
            bodyEl.value = getPlainTextFromCell(tds[5]);
            noteEl.value = getPlainTextFromCell(tds[6]);
        }

        const readOnlyMode = !isNew && isLocked;
        [catEl, nameEl, recEl, noteEl, subjEl, bodyEl].forEach(el => {
            el.readOnly = readOnlyMode;
        });
        saveBtn.style.display = readOnlyMode ? 'none' : 'inline-flex';

        document.getElementById('mail-format-modal').classList.add('active');
    }

    function closeMailFormatModal() {
        document.getElementById('mail-format-modal').classList.remove('active');
        currentEditingMailRow = null;
    }

    async function saveMailFormatModal() {
        const category = document.getElementById('mf-modal-category').value.trim();
        const name = document.getElementById('mf-modal-name').value.trim();
        const recipients = document.getElementById('mf-modal-recipients').value.trim();
        const note = document.getElementById('mf-modal-note').value.trim();
        const subject = document.getElementById('mf-modal-subject').value.trim();
        const body = document.getElementById('mf-modal-body').value.trim();

        if (!name && !subject) {
            alert('포맷명 또는 메일 제목을 입력해주세요.');
            return;
        }

        if (currentEditingMailRow) {
            const tds = currentEditingMailRow.querySelectorAll('td');
            const catInput = tds[1].querySelector('input');
            if (catInput) catInput.value = category;
            else tds[1].textContent = category;
            tds[2].textContent = name;
            tds[3].textContent = recipients;
            tds[4].textContent = subject;
            tds[5].textContent = body;
            tds[6].textContent = note;
        } else {
            addMailFormatRow({
                no: String(document.querySelectorAll('#mail-format-tbody tr').length + 1),
                category,
                name,
                recipients,
                subject,
                body,
                note
            });
        }

        await saveMailFormatData();
        updateMailFormatCategoryFilter();
        filterMailFormatTable();
        closeMailFormatModal();
        showToast('메일 포맷이 저장되었습니다.');
    }

    async function copyMailField(type) {
        const subject = document.getElementById('mf-modal-subject').value;
        const body = document.getElementById('mf-modal-body').value;
        let textToCopy = '';
        let label = '';

        if (type === 'subject') {
            textToCopy = subject;
            label = '메일 제목이';
        } else if (type === 'body') {
            textToCopy = body;
            label = '메일 본문이';
        } else {
            textToCopy = `[제목]\n${subject}\n\n[본문]\n${body}`;
            label = '메일 제목과 본문이';
        }

        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(textToCopy);
            } else {
                const ta = document.createElement('textarea');
                ta.value = textToCopy;
                ta.style.position = 'fixed';
                ta.style.left = '-9999px';
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                ta.remove();
            }
            showToast(`${label} 클립보드에 복사되었습니다.`);
        } catch (err) {
            alert('복사에 실패했습니다. 텍스트를 직접 선택하여 복사해주세요.');
        }
    }

    async function downloadMailFormatTemplate() {
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet('메일포맷_양식');
        ws.columns = [
            { header: '번호', width: 8 },
            { header: '분류', width: 18 },
            { header: '포맷명', width: 25 },
            { header: '수신/참조', width: 25 },
            { header: '메일 제목', width: 40 },
            { header: '메일 본문', width: 60 },
            { header: '비고', width: 20 }
        ];
        ws.getRow(1).eachCell((c) => {
            c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF70AD47' } };
            c.font = { color: { argb: 'FFFFFFFF' }, bold: true };
            c.alignment = { horizontal: 'center', vertical: 'middle' };
            c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        });

        ws.dataValidations.add('B2:B9999', {
            type: 'list',
            allowBlank: true,
            formulae: ['"취약점 점검 요청,자료 요청,정기점검 안내,패치 작업 안내,이슈 협조 요청,기타"']
        });

        ws.addRow([
            '1',
            '취약점 점검 요청',
            '월간 취약점 점검 요청 메일',
            '협력사 엔지니어(정/부), 시스템 담당자',
            '[보안유지보수] 2026년 OO월 정보보호시스템 취약점 점검 요청의 건',
            '안녕하세요, 보안운영팀입니다.\n\n금월 취약점 점검을 요청드립니다.\n첨부된 점검표 작성 후 기한 내 회신 부탁드립니다.\n감사합니다.',
            '점검표 엑셀 첨부'
        ]);

        ws.eachRow((row, rNumber) => {
            if (rNumber > 1) {
                row.eachCell((c, colNum) => {
                    c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
                    c.alignment = { vertical: 'middle', horizontal: colNum <= 2 ? 'center' : 'left', wrapText: true };
                });
            }
        });

        const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = '메일포맷_양식.xlsx';
        a.click();
    }

    document.getElementById('excel-upload-mail-format').addEventListener('change', async function(e) {
        const file = e.target.files[0]; if (!file) return;
        const reader = new FileReader();
        reader.onload = async (event) => {
            const wb = new ExcelJS.Workbook();
            await wb.xlsx.load(event.target.result);
            const ws = wb.worksheets[0];
            const tbody = document.getElementById('mail-format-tbody');
            tbody.innerHTML = '';

            ws.eachRow((row, rNumber) => {
                if (rNumber > 1) {
                    const rowData = {
                        no: getCellValue(row.getCell(1)),
                        category: getCellValue(row.getCell(2)),
                        name: getCellValue(row.getCell(3)),
                        recipients: getCellValue(row.getCell(4)),
                        subject: getCellValue(row.getCell(5)),
                        body: getCellValue(row.getCell(6)),
                        note: getCellValue(row.getCell(7))
                    };
                    if (rowData.name || rowData.subject || rowData.body || rowData.category) {
                        addMailFormatRow(rowData);
                    }
                }
            });

            if (tbody.children.length === 0) addMailFormatRow();
            await saveMailFormatData();
            updateMailFormatCategoryFilter();
            filterMailFormatTable();
            showToast('메일 포맷 엑셀이 로드되었습니다.');
        };
        reader.readAsArrayBuffer(file);
        e.target.value = '';
    });

    async function exportMailFormatExcel() {
        await saveMailFormatData();
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet('메일포맷');
        ws.columns = [
            { header: '번호', width: 8 },
            { header: '분류', width: 18 },
            { header: '포맷명', width: 25 },
            { header: '수신/참조', width: 25 },
            { header: '메일 제목', width: 40 },
            { header: '메일 본문', width: 60 },
            { header: '비고', width: 20 }
        ];

        ws.getRow(1).eachCell((c) => {
            c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF70AD47' } };
            c.font = { color: { argb: 'FFFFFFFF' }, bold: true };
            c.alignment = { horizontal: 'center', vertical: 'middle' };
            c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        });

        ws.dataValidations.add('B2:B9999', {
            type: 'list',
            allowBlank: true,
            formulae: ['"취약점 점검 요청,자료 요청,정기점검 안내,패치 작업 안내,이슈 협조 요청,기타"']
        });

        document.querySelectorAll('#mail-format-tbody tr').forEach(tr => {
            if (tr.style.display === 'none') return;
            const tds = tr.querySelectorAll('td');
            if (tds.length >= 7) {
                const catInput = tds[1].querySelector('input');
                const row = ws.addRow([
                    getPlainTextFromCell(tds[0]),
                    catInput ? catInput.value.trim() : getPlainTextFromCell(tds[1]),
                    getPlainTextFromCell(tds[2]),
                    getPlainTextFromCell(tds[3]),
                    getPlainTextFromCell(tds[4]),
                    getPlainTextFromCell(tds[5]),
                    getPlainTextFromCell(tds[6])
                ]);
                row.eachCell((c, colNum) => {
                    c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
                    c.alignment = { vertical: 'middle', horizontal: colNum <= 2 ? 'center' : 'left', wrapText: true };
                });
            }
        });

        const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `메일포맷_${dateStr}.xlsx`;
        a.click();
    }
