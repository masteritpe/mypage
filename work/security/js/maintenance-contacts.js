// === 연락처 (협력업체 / 시스템별 담당자) ===
    async function saveContactData() {
        const pRows = document.getElementById('contact-partner-tbody').querySelectorAll('tr');
        const pData = Array.from(pRows).map(tr => {
            const tds = tr.querySelectorAll('td');
            if(tds.length >= 11) return { c1: tds[0].innerHTML.trim(), c2: tds[1].innerHTML.trim(), c3: tds[2].innerHTML.trim(), c4: tds[3].innerHTML.trim(), c5: tds[4].innerHTML.trim(), c6: tds[5].innerHTML.trim(), c7: tds[6].innerHTML.trim(), c8: tds[7].innerHTML.trim(), c9: tds[8].innerHTML.trim(), c10: tds[9].innerHTML.trim(), c11: tds[10].innerHTML.trim() };
            return null;
        }).filter(Boolean);

        const mRows = document.getElementById('contact-manager-tbody').querySelectorAll('tr');
        const mData = Array.from(mRows).map(tr => {
            const tds = tr.querySelectorAll('td');
            if(tds.length >= 8) return { c1: tds[0].innerHTML.trim(), c2: tds[1].innerHTML.trim(), c3: tds[2].innerHTML.trim(), c4: tds[3].innerHTML.trim(), c5: tds[4].innerHTML.trim(), c6: tds[5].innerHTML.trim(), c7: tds[6].innerHTML.trim() };
            return null;
        }).filter(Boolean);

        const metaData = {
            aName: document.getElementById('th-manager-a').innerText,
            bName: document.getElementById('th-manager-b').innerText
        };

        await saveToDB('tables', { id: 'contact_partner', data: pData });
        await saveToDB('tables', { id: 'contact_manager', data: mData, meta: metaData });
    }

    function addContactPartnerRow(data = ['', '', '', '', '', '', '', '', '', '', '']) {
        const tbody = document.getElementById('contact-partner-tbody'); const tr = document.createElement('tr');
        for(let i=0; i<11; i++) {
            const td = document.createElement('td');
            td.className = 'editable-cell'; td.contentEditable = "true"; td.setAttribute('spellcheck', 'false');
            td.innerHTML = data[i] || ''; 
            tr.appendChild(td);
        }
        const delTd = document.createElement('td'); delTd.className = 'no-print';
        delTd.innerHTML = `<button class="btn btn-danger" style="height:28px; padding:0 8px; font-size:13px;" onclick="this.closest('tr').remove(); saveContactData();"><i class="fas fa-trash"></i></button>`;
        tr.appendChild(delTd);
        tbody.appendChild(tr);
        applyLockState();
    }

    function addContactManagerRow(data = ['', '', '', '', '', '', '']) {
        const tbody = document.getElementById('contact-manager-tbody'); const tr = document.createElement('tr');
        for(let i=0; i<7; i++) {
            const td = document.createElement('td');
            td.className = 'editable-cell'; td.contentEditable = "true"; td.setAttribute('spellcheck', 'false');
            td.innerHTML = data[i] || '';
            tr.appendChild(td);
        }
        const delTd = document.createElement('td'); delTd.className = 'no-print';
        delTd.innerHTML = `<button class="btn btn-danger" style="height:28px; padding:0 8px; font-size:13px;" onclick="this.closest('tr').remove(); saveContactData();"><i class="fas fa-trash"></i></button>`;
        tr.appendChild(delTd);
        tbody.appendChild(tr);
        applyLockState();
    }

    async function downloadContactTemplate() { 
        const wb = new ExcelJS.Workbook();
        const ws1 = wb.addWorksheet('협력업체');
        ws1.columns = [{ width: 6 }, { width: 20 }, { width: 15 }, { width: 15 }, { width: 15 }, { width: 15 }, { width: 20 }, { width: 15 }, { width: 15 }, { width: 20 }, { width: 15 }];
        ws1.addRow(['번호', '세부내역', '협력사', 'OS', '엔지니어(정) 이름', '전화번호', 'E-MAIL', '엔지니어(부) 이름', '전화번호', 'E-MAIL', '비고']);
        const buffer = await wb.xlsx.writeBuffer(); const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '보안_연락처_양식.xlsx'; a.click();
    }
    
    document.getElementById('excel-upload-contact').addEventListener('change', async function(e) {
        const file = e.target.files[0]; if (!file) return;
        const reader = new FileReader();
        reader.onload = async (event) => {
            const arrayBuffer = event.target.result; const wb = new ExcelJS.Workbook(); await wb.xlsx.load(arrayBuffer);
            const wsPartner = wb.worksheets.find(s => s.name.includes('협력')) || wb.worksheets[0];
            if(wsPartner) {
                const tbody = document.getElementById('contact-partner-tbody'); tbody.innerHTML = '';
                let pHeadInfo = findHeaderColAndRow(wsPartner); let pStartCol = pHeadInfo.col !== -1 ? pHeadInfo.col : 2; let pStartRow = pHeadInfo.row !== -1 ? pHeadInfo.row + 1 : 3;
                pStartRow = getActualStartRow(wsPartner, pStartRow, pStartCol, ['번호', '세부내역', '협력사', 'OS', '이름', '전화번호', 'E-MAIL', '엔지니어']);
                wsPartner.eachRow((row, rIdx) => {
                    if (rIdx >= pStartRow) {
                        let rowData = []; let hasData = false;
                        for(let i=0; i<11; i++) { const val = getCellValueHTML(row.getCell(pStartCol + i)); rowData.push(val); if(val) hasData = true; } 
                        if(hasData) addContactPartnerRow(rowData);
                    }
                });
                if(tbody.children.length===0) addContactPartnerRow();
            }
            saveContactData(); showToast('연락처 엑셀이 업로드되었습니다.');
        };
        reader.readAsArrayBuffer(file); e.target.value = '';
    });
    
    async function exportContactExcel() { 
        const wb = new ExcelJS.Workbook(); const ws1 = wb.addWorksheet('협력업체');
        ws1.columns = [{ width: 6 }, { width: 20 }, { width: 15 }, { width: 15 }, { width: 15 }, { width: 15 }, { width: 20 }, { width: 15 }, { width: 15 }, { width: 20 }, { width: 15 }];
        ws1.addRow(['번호', '세부내역', '협력사', 'OS', '엔지니어(정) 이름', '전화번호', 'E-MAIL', '엔지니어(부) 이름', '전화번호', 'E-MAIL', '비고']);
        document.getElementById('contact-partner-tbody').querySelectorAll('tr').forEach(tr => {
            const tds = tr.querySelectorAll('td'); if(tds.length >= 11) ws1.addRow([tds[0].innerText, tds[1].innerText, tds[2].innerText, tds[3].innerText, tds[4].innerText, tds[5].innerText, tds[6].innerText, tds[7].innerText, tds[8].innerText, tds[9].innerText, tds[10].innerText]); 
        });
        const dateStr = new Date().toISOString().slice(0,10).replace(/-/g, '');
        const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `보안연락처_통합_${dateStr}.xlsx`; a.click();
    }
