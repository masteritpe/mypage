// === 유지보수 일정관리 ===
let currentEditingSheetName = '기본일정';
let scheduleWorkbook = null;

	async function saveCurrentScheduleToDB() {
        if (!currentEditingSheetName) return;
        const rows = document.getElementById('schedule-tbody').querySelectorAll('tr');
        const data = Array.from(rows).map(tr => {
            const tds = tr.querySelectorAll('td');
            if(tds.length >= 9) {
                const timeInput = tds[6].querySelector('select, input'); const monthInput = tds[7].querySelector('select, input');
                return { no: tds[0].innerHTML.trim(), sys: tds[1].innerHTML.trim(), detail: tds[2].innerHTML.trim(), partner: tds[3].innerHTML.trim(), eng: tds[4].innerHTML.trim(), date: tds[5].innerHTML.trim(), time: timeInput ? timeInput.value.trim() : tds[6].innerHTML.trim(), month: monthInput ? monthInput.value.trim() : tds[7].innerHTML.trim(), note: tds[8].innerHTML.trim() };
            } return null;
        }).filter(Boolean);
        await saveToDB('schedules', { sheetName: currentEditingSheetName, rows: data });
    }

    async function loadScheduleSheetFromDB(sheetName) {
        currentEditingSheetName = sheetName;
        document.getElementById('print-subtitle-schedule').textContent = `[${sheetName}] 보안 시스템 점검 상세 일정`;
        document.getElementById('schedule-file-name').textContent = "로컬 DB 로드됨";
        const res = await getFromDB('schedules', sheetName);
        const tbody = document.getElementById('schedule-tbody'); tbody.innerHTML = '';
        if (res && res.rows.length > 0) res.rows.forEach(r => { addScheduleRow([r.no, r.sys, r.detail, r.partner, r.eng, r.date, r.time, r.month, r.note]); });
        else addScheduleRow();
        updateScheduleSummary();
        applyLockState();
    }

    // === 일정관리 스크립트 ===
    document.getElementById('schedule-sheet-selector').addEventListener('change', async function(e) {
        if(e.target.value) { await saveCurrentScheduleToDB(); loadScheduleSheetFromDB(e.target.value); }
    });

	async function addNewScheduleSheet() {
        await saveCurrentScheduleToDB(); 
		// 현재 '월'을 가져옵니다. (getMonth()는 0부터 시작하므로 +1을 해줍니다)
        const currentMonth = new Date().getMonth() + 1;
        // 모달 입력창의 기본값을 설정합니다. (예: 11월유지보수일정)
        document.getElementById('new-sheet-name').value = `${currentMonth}월유지보수일정`;
        document.getElementById('sheet-create-modal').classList.add('active');
    }

    function closeSheetCreateModal() {
        document.getElementById('sheet-create-modal').classList.remove('active');
    }

    async function confirmAddNewScheduleSheet() {
        const sheetName = document.getElementById('new-sheet-name').value.trim();
        
        if (!sheetName) {
            alert("시트 이름을 입력해주세요.");
            return;
        }

        const existing = await getFromDB('schedules', sheetName);
        if (existing) {
            alert('이미 존재하는 시트 이름입니다.');
            return;
        }

        await saveToDB('schedules', { sheetName: sheetName, rows: [] });
        
        const s_all = await getAllFromDB('schedules');
        s_all.sort((a, b) => a.sheetName.localeCompare(b.sheetName, undefined, {numeric: true, sensitivity: 'base'}));
        
        const selector = document.getElementById('schedule-sheet-selector');
        selector.innerHTML = '';
        s_all.forEach(s => { const op = document.createElement('option'); op.value = s.sheetName; op.textContent = s.sheetName; selector.appendChild(op); });
        selector.value = sheetName;

        showToast(`'${sheetName}' 시트가 생성되었습니다.`);
        closeSheetCreateModal();
        loadScheduleSheetFromDB(sheetName);
    }

    async function openSheetManagerModal() {
        await saveCurrentScheduleToDB(); 
        const s_all = await getAllFromDB('schedules');
        s_all.sort((a, b) => a.sheetName.localeCompare(b.sheetName, undefined, {numeric: true, sensitivity: 'base'}));
        
        const selector = document.getElementById('manage-sheet-selector');
        selector.innerHTML = '';
        if (s_all.length === 0) {
            alert("관리할 시트가 없습니다.");
            return;
        }
        s_all.forEach(s => {
            const op = document.createElement('option');
            op.value = s.sheetName; op.textContent = s.sheetName;
            selector.appendChild(op);
        });
        selector.value = currentEditingSheetName;
        document.getElementById('manage-sheet-name').value = currentEditingSheetName;
        document.getElementById('sheet-manager-modal').classList.add('active');
    }

    function closeSheetManagerModal() {
        document.getElementById('sheet-manager-modal').classList.remove('active');
    }

    async function deleteSelectedSheet() {
        const targetSheet = document.getElementById('manage-sheet-selector').value;
        if(!targetSheet) return;
        if(!confirm(`정말로 '${targetSheet}' 시트를 삭제하시겠습니까?`)) return;
        
        const tx = db.transaction('schedules', 'readwrite');
        const store = tx.objectStore('schedules');
        store.delete(targetSheet);
        
        tx.oncomplete = async () => {
            showToast(`'${targetSheet}' 시트가 삭제되었습니다.`);
            closeSheetManagerModal();
            
            const s_all = await getAllFromDB('schedules');
            s_all.sort((a, b) => a.sheetName.localeCompare(b.sheetName, undefined, {numeric: true, sensitivity: 'base'}));
            
            const mainSelector = document.getElementById('schedule-sheet-selector');
            mainSelector.innerHTML = '';
            if(s_all.length > 0) {
                s_all.forEach(s => { const op = document.createElement('option'); op.value = s.sheetName; op.textContent = s.sheetName; mainSelector.appendChild(op); });
                mainSelector.value = s_all[0].sheetName;
                loadScheduleSheetFromDB(s_all[0].sheetName);
            } else {
                currentEditingSheetName = '기본일정'; 
                mainSelector.innerHTML = `<option value="기본일정">기본일정</option>`;
                document.getElementById('schedule-tbody').innerHTML = ''; 
                addScheduleRow();
                document.getElementById('print-subtitle-schedule').textContent = `[기본일정] 보안 시스템 점검 상세 일정`;
                updateScheduleSummary();
            }
        };
    }

    async function renameSelectedSheet() {
        const oldName = document.getElementById('manage-sheet-selector').value;
        const newName = document.getElementById('manage-sheet-name').value.trim();
        
        if(!oldName || !newName) return;
        if(oldName === newName) {
            closeSheetManagerModal();
            return;
        }
        
        const existing = await getFromDB('schedules', newName);
        if (existing) {
            alert('이미 존재하는 시트 이름입니다.');
            return;
        }
        
        const sheetData = await getFromDB('schedules', oldName);
        sheetData.sheetName = newName; 
        
        const tx = db.transaction('schedules', 'readwrite');
        const store = tx.objectStore('schedules');
        store.delete(oldName);
        store.put(sheetData);
        
        tx.oncomplete = async () => {
            showToast(`시트 이름이 '${newName}'(으)로 변경되었습니다.`);
            closeSheetManagerModal();
            
            if(currentEditingSheetName === oldName) {
                currentEditingSheetName = newName;
            }
            
            const s_all = await getAllFromDB('schedules');
            s_all.sort((a, b) => a.sheetName.localeCompare(b.sheetName, undefined, {numeric: true, sensitivity: 'base'}));
            
            const mainSelector = document.getElementById('schedule-sheet-selector');
            mainSelector.innerHTML = '';
            s_all.forEach(s => { const op = document.createElement('option'); op.value = s.sheetName; op.textContent = s.sheetName; mainSelector.appendChild(op); });
            mainSelector.value = currentEditingSheetName;
            document.getElementById('print-subtitle-schedule').textContent = `[${currentEditingSheetName}] 보안 시스템 점검 상세 일정`;
        };
    }

	function updateScheduleSummary() { 
        const rows = document.getElementById('schedule-tbody').querySelectorAll('tr');
        const dataMap = {}; const datesSet = new Set();
        rows.forEach(tr => {
            const tds = tr.querySelectorAll('td');
            if(tds.length >= 9) {
                const eng = tds[4].innerText.trim(); const date = tds[5].innerText.trim();
                const timeInput = tds[6].querySelector('select, input'); const time = timeInput ? timeInput.value.trim() : tds[6].innerText.trim();
                if (date && date.toLowerCase() !== 'pass') { datesSet.add(date); if (!dataMap[date]) dataMap[date] = {}; if (!dataMap[date][time]) dataMap[date][time] = new Set(); if (eng) eng.split(',').map(e => e.trim()).forEach(e => { if(e) dataMap[date][time].add(e); }); }
            }
        });
        const dates = Array.from(datesSet).sort(); const times = ['10시', '14시', '16시'];
        let theadHtml = `<tr><th style="width: 80px; text-align: center; background: #f1f5f9;">시간</th>`; dates.forEach(d => theadHtml += `<th style="text-align: center; background: #f1f5f9;">${d}</th>`); document.getElementById('summary-thead').innerHTML = theadHtml + '</tr>';
        let tbodyHtml = ''; if (dates.length === 0) tbodyHtml = `<tr><td colspan="2" style="text-align:center; color: var(--text-muted); padding: 20px;">상단 표에 일정을 입력하면 자동으로 집계됩니다.</td></tr>`; else { times.forEach(t => { tbodyHtml += `<tr><td style="text-align: center; font-weight: bold; background: #f8fafc;">${t}</td>`; dates.forEach(d => tbodyHtml += `<td style="text-align: center;">${dataMap[d] && dataMap[d][t] ? Array.from(dataMap[d][t]).join(', ') : ''}</td>`); tbodyHtml += `</tr>`; }); } document.getElementById('summary-tbody').innerHTML = tbodyHtml;
    }

	function addScheduleRow(data = ['', '', '', '', '', '', '', '', ''], skipSave = false) {
        const tr = document.createElement('tr');
        const timeOptions = ['10시', '14시', '16시'];
        const monthOptions = ['매월', '격월(홀수달)', '분기(3,6,9,12)'];

        const buildSelectHtml = (options, rawVal) => {
            const val = stripHTML(rawVal || '').trim();
            const opts = [...options];
            if (val && !opts.includes(val)) opts.push(val);
            const optionsHtml = [`<option value="" ${val === '' ? 'selected' : ''}></option>`]
                .concat(opts.map(opt => `<option value="${opt}" ${val === opt ? 'selected' : ''}>${opt}</option>`))
                .join('');
            return `<select class="status-select" onchange="saveCurrentScheduleToDB(); updateScheduleSummary();">${optionsHtml}</select>`;
        };

        for(let i=0; i<9; i++) {
            const td = document.createElement('td');
            if (i === 6) td.innerHTML = buildSelectHtml(timeOptions, data[i]);
            else if (i === 7) td.innerHTML = buildSelectHtml(monthOptions, data[i]);
            else { td.className = 'editable-cell'; td.contentEditable = "true"; td.setAttribute('spellcheck', 'false'); td.innerHTML = data[i] || ''; if([0, 5].includes(i)) td.style.textAlign = 'center'; }
            td.style.padding = [6,7].includes(i) ? "0" : ""; tr.appendChild(td);
        }
        const delTd = document.createElement('td'); delTd.className = 'no-print btn-edit-only'; delTd.style.textAlign = 'center'; delTd.innerHTML = `<button class="btn btn-danger" style="height:28px; padding:0 8px; font-size:13px;" onclick="this.closest('tr').remove(); updateScheduleSummary(); forceSaveAll(false);"><i class="fas fa-trash"></i></button>`; tr.appendChild(delTd);
        document.getElementById('schedule-tbody').appendChild(tr);
        applyPassStyle(tr);

        if (!skipSave) {
            updateScheduleSummary();
            forceSaveAll(false);
            applyLockState();
        }
    }

    function openScheduleSystemImportModal() {
        const modal = document.getElementById('schedule-system-import-modal');
        if (modal) modal.classList.add('active');
    }

    function closeScheduleSystemImportModal() {
        const modal = document.getElementById('schedule-system-import-modal');
        if (modal) modal.classList.remove('active');
    }

    async function confirmImportSystemsToSchedule() {
        try {
            let baseSystems = [];
            if (typeof getBaseSystemsFromContactsOrFixed === 'function') {
                baseSystems = await Promise.resolve(getBaseSystemsFromContactsOrFixed());
            }

            if (!Array.isArray(baseSystems) || baseSystems.length === 0) {
                baseSystems = [];
                document.querySelectorAll('#contact-manager-tbody tr').forEach((tr, idx) => {
                    const tds = tr.querySelectorAll('td');
                    if (tds.length >= 7) {
                        const sys = stripHTML(tds[1].innerHTML).trim();
                        const detail = stripHTML(tds[2].innerHTML).trim();
                        const partner = stripHTML(tds[3].innerHTML).trim();
                        const eng = stripHTML(tds[6].innerHTML).trim();
                        if (sys || detail) baseSystems.push([String(idx + 1), sys, detail, partner, eng]);
                    }
                });
                if (baseSystems.length === 0) {
                    baseSystems = FIXED_16_SYSTEMS.map(s => [s[0], s[1], s[2], s[3], s[4]]);
                }
            }

            const tbody = document.getElementById('schedule-tbody');
            tbody.innerHTML = '';
            baseSystems.forEach((sys, idx) => {
                addScheduleRow([sys[0] || String(idx + 1), sys[1] || '', sys[2] || '', sys[3] || '', sys[4] || '', '', '', '', ''], true);
            });

            updateScheduleSummary();
            await saveCurrentScheduleToDB();
            applyLockState();
            showToast('연락처(시스템별 담당자) 기준 시스템 목록을 불러왔습니다.');
        } catch (err) {
            console.error('시스템 불러오기 오류:', err);
            alert('시스템 불러오기 중 오류가 발생했습니다. 콘솔(F12)을 확인해 주세요.');
        } finally {
            closeScheduleSystemImportModal();
        }
    }

    // 일정 항목 'Pass' 입력 시 스타일 및 시간 선택 비활성화 적용 함수
    function applyPassStyle(tr) {
        const tds = tr.querySelectorAll('td');
        if (tds.length < 9) return;

        const dateCell = tds[5];
        const timeInput = tds[6].querySelector('select, input');
        const isPass = dateCell.innerText.trim().toLowerCase() === 'pass';

        if (isPass) {
            tr.style.backgroundColor = '#e2e8f0';
            tds.forEach(td => {
                if(td.classList.contains('editable-cell')) td.style.backgroundColor = 'transparent'; 
            });
            if (timeInput) {
                timeInput.value = '';
                timeInput.disabled = true;
                timeInput.style.pointerEvents = 'none';
            }
        } else {
            tr.style.backgroundColor = '';
            tds.forEach(td => {
                if(td.classList.contains('editable-cell')) td.style.backgroundColor = '';
            });
            if (timeInput) {
                timeInput.disabled = isLocked;
                timeInput.style.pointerEvents = 'auto';
            }
        }
    }
    
    document.getElementById('excel-upload-schedule').addEventListener('change', async function(e) {
        const file = e.target.files[0]; if (!file) return;
        const reader = new FileReader();
        reader.onload = async (event) => {
            const wb = new ExcelJS.Workbook(); await wb.xlsx.load(event.target.result); scheduleWorkbook = wb;
            
            for (const sheet of wb.worksheets) {
                let headerRowIdx = -1; let colMap = { no: -1, sys: -1, detail: -1, partner: -1, eng: -1, date: -1, time: -1, month: -1, note: -1 };
                for(let r=1; r<=10; r++) { 
                    let found = false;
                    sheet.getRow(r).eachCell((cell, colNum) => {
                        const val = String(getCellValue(cell)).replace(/\s+/g, '');
                        if(val.includes('번호')) { colMap.no = colNum; found = true; } 
                        else if(val.includes('정보보호시스템') || val.includes('시스템')) { colMap.sys = colNum; found = true; } 
                        else if(val.includes('세부내역')) { colMap.detail = colNum; found = true; } 
                        else if(val.includes('협력사')) { colMap.partner = colNum; found = true; } 
                        else if(val.includes('엔지니어')) { colMap.eng = colNum; found = true; } 
                        else if(val.includes('일정')) { colMap.date = colNum; found = true; } 
                        else if(val.includes('시간')) { colMap.time = colNum; found = true; } 
                        else if(val.includes('점검월')) { colMap.month = colNum; found = true; } 
                        else if(val.includes('비고')) { colMap.note = colNum; found = true; }
                    });
                    if(found && (colMap.sys !== -1 || colMap.no !== -1)) { headerRowIdx = r; break; }
                }
                if(headerRowIdx === -1) { headerRowIdx = 1; colMap = { no: 2, sys: 3, detail: 4, partner: 5, eng: 6, date: 7, time: 8, month: 9, note: 10 }; }
                let rowsData = [];
                sheet.eachRow((row, rNumber) => {
                    if(rNumber <= headerRowIdx) return; 
                    let rData = { 
                        no: colMap.no !== -1 ? getCellValueHTML(row.getCell(colMap.no)) : '', 
                        sys: colMap.sys !== -1 ? getCellValueHTML(row.getCell(colMap.sys)) : '', 
                        detail: colMap.detail !== -1 ? getCellValueHTML(row.getCell(colMap.detail)) : '', 
                        partner: colMap.partner !== -1 ? getCellValueHTML(row.getCell(colMap.partner)) : '', 
                        eng: colMap.eng !== -1 ? getCellValueHTML(row.getCell(colMap.eng)) : '', 
                        date: colMap.date !== -1 ? getCellValueHTML(row.getCell(colMap.date)) : '', 
                        time: colMap.time !== -1 ? getCellValueHTML(row.getCell(colMap.time)) : '', 
                        month: colMap.month !== -1 ? getCellValueHTML(row.getCell(colMap.month)) : '', 
                        note: colMap.note !== -1 ? getCellValueHTML(row.getCell(colMap.note)) : '' 
                    };
                    
                    const noVal = stripHTML(rData.no).replace(/\s+/g, '');
                    if (noVal && !/^\d+$/.test(noVal)) return; 

                    if(rData.sys || rData.no || rData.detail) rowsData.push(rData);
                });
                await saveToDB('schedules', { sheetName: sheet.name, rows: rowsData });
            }
            
            showToast('엑셀 일정이 DB에 저장되었습니다.');
            
            const s_all = await getAllFromDB('schedules');
            s_all.sort((a, b) => a.sheetName.localeCompare(b.sheetName, undefined, {numeric: true, sensitivity: 'base'}));
            const selector = document.getElementById('schedule-sheet-selector'); selector.innerHTML = '';
            s_all.forEach(s => { const op = document.createElement('option'); op.value = s.sheetName; op.textContent = s.sheetName; selector.appendChild(op); });
            
            if(wb.worksheets.length > 0) {
                selector.value = wb.worksheets[0].name;
                loadScheduleSheetFromDB(wb.worksheets[0].name);
            }
        }; reader.readAsArrayBuffer(file);
        e.target.value = '';
    });

    function writeScheduleDataToWorksheet(ws, mainDataRows, summaryData) {
        ws.columns = [{ width: 2 }, { header: '번호', width: 8 }, { header: '정보보호시스템', width: 25 }, { header: '세부내역', width: 25 }, { header: '협력사', width: 15 }, { header: '엔지니어', width: 15 }, { header: '일정', width: 15 }, { header: '시간', width: 10 }, { header: '점검월', width: 15 }, { header: '비고', width: 20 }];
        
        ws.getRow(1).eachCell((c, i) => { 
            if(i>1){ 
                c.fill={type:'pattern', pattern:'solid', fgColor:{argb:'FF70AD47'}}; 
                c.font={color:{argb:'FFFFFFFF'}, bold:true}; 
                c.alignment={horizontal:'center'}; 
                c.border={top:{style:'thin'},left:{style:'thin'},bottom:{style:'thin'},right:{style:'thin'}}; 
            }
        });

        mainDataRows.forEach(r => ws.addRow(['', ...r]));
        
        if (summaryData.header && summaryData.header.length > 0) {
            ws.addRow([]); ws.addRow([]);
            const sumHeadRow = ws.addRow(['', ...summaryData.header]); 
            sumHeadRow.eachCell((c, i) => { 
                if(i>1){ 
                    c.fill={type:'pattern', pattern:'solid', fgColor:{argb:'FF70AD47'}}; 
                    c.font={color:{argb:'FFFFFFFF'}, bold:true}; 
                    c.alignment={horizontal:'center'}; 
                    c.border={top:{style:'thin'},left:{style:'thin'},bottom:{style:'thin'},right:{style:'thin'}}; 
                }
            });
            summaryData.rows.forEach(r => {
                const dataRow = ws.addRow(['', ...r]);
                dataRow.eachCell((c, i) => { 
                    if(i>1){ 
                        c.alignment={horizontal:'center'}; 
                        c.border={top:{style:'thin'},left:{style:'thin'},bottom:{style:'thin'},right:{style:'thin'}}; 
                    }
                });
            });
        }
        
        ws.eachRow((row, rNumber) => { 
            if(rNumber > 1 && rNumber <= mainDataRows.length + 1) { 
                row.eachCell((c, i) => { 
                    if(i>1) c.border={top:{style:'thin'},left:{style:'thin'},bottom:{style:'thin'},right:{style:'thin'}}; 
                }); 
            } 
        });
    }

    async function downloadScheduleTemplate() {
        const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('일정관리_양식');
        ws.columns = [{ width: 2 }, { header: '번호', width: 8 }, { header: '정보보호시스템', width: 25 }, { header: '세부내역', width: 25 }, { header: '협력사', width: 15 }, { header: '엔지니어', width: 15 }, { header: '일정', width: 15 }, { header: '시간', width: 10 }, { header: '점검월', width: 15 }, { header: '비고', width: 20 }];
        
        ws.getRow(1).eachCell((c, i) => { 
            if(i>1){ 
                c.fill={type:'pattern', pattern:'solid', fgColor:{argb:'FF70AD47'}}; 
                c.font={color:{argb:'FFFFFFFF'}, bold:true}; 
                c.alignment={horizontal:'center'}; 
                c.border={top:{style:'thin'},left:{style:'thin'},bottom:{style:'thin'},right:{style:'thin'}}; 
            }
        });

        ws.addRow(['', '1', '방화벽(FW)', '정책점검', 'A시큐리티', '홍길동', '09월 17일', '14시', '매월', '']);
        const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '보안점검_일정관리_양식.xlsx'; a.click();
    }

    async function exportScheduleExcel(exportAll = false) {
        await saveCurrentScheduleToDB();
        const sumThead = document.getElementById('summary-thead'); const currentSumHeader = Array.from(sumThead.querySelectorAll('th')).map(th => th.innerText.trim());
        const currentSumRows = []; document.getElementById('summary-tbody').querySelectorAll('tr').forEach(tr => { const trData = Array.from(tr.querySelectorAll('td')).map(td => td.innerText.trim()); if(trData.length > 1) currentSumRows.push(trData); });
        const currentSummaryData = { header: currentSumHeader, rows: currentSumRows };
        const newWb = new ExcelJS.Workbook();
        
        const extractTableArray = (rows) => rows.map(r => [
            stripHTML(r.no), stripHTML(r.sys), stripHTML(r.detail), 
            stripHTML(r.partner), stripHTML(r.eng), stripHTML(r.date), 
            stripHTML(r.time), stripHTML(r.month), stripHTML(r.note)
        ]);

		if (exportAll) {
                const allSheets = await getAllFromDB('schedules');
                allSheets.forEach(s => {
                    const newWs = newWb.addWorksheet(s.sheetName); const mainData = extractTableArray(s.rows);
                    const dMap = {}; const dSet = new Set();
                    // 수정된 부분: date가 존재하고, 대소문자 구분 없이 'pass'가 아닐 경우에만 집계
                    mainData.forEach(r => { const eng = r[4]; const date = r[5]; const time = r[6]; if (date && date.toLowerCase() !== 'pass') { dSet.add(date); if (!dMap[date]) dMap[date] = {}; if (!dMap[date][time]) dMap[date][time] = new Set(); if (eng) eng.split(',').map(e => e.trim()).forEach(e => { if(e) dMap[date][time].add(e); }); } });
                    const dArr = Array.from(dSet).sort(); const tArr = ['10시', '14시', '16시'];
                    let sHead = ['시간']; dArr.forEach(d => sHead.push(d)); let sRows = [];
                    if (dArr.length > 0) tArr.forEach(t => { let sR = [t]; dArr.forEach(d => sR.push(dMap[d] && dMap[d][t] ? Array.from(dMap[d][t]).join(', ') : '')); sRows.push(sR); });
                    writeScheduleDataToWorksheet(newWs, mainData, { header: sHead, rows: sRows });
                });
        } else {
            const sName = currentEditingSheetName || '유지보수일정'; const newWs = newWb.addWorksheet(sName);
            const currentSheetData = await getFromDB('schedules', sName); const mainData = currentSheetData ? extractTableArray(currentSheetData.rows) : [];
            writeScheduleDataToWorksheet(newWs, mainData, { header: currentSumHeader, rows: currentSumRows });
        }

        const dateStr = new Date().toISOString().slice(0,10).replace(/-/g, '');
        const fileName = exportAll ? `유지보수일정_통합_${dateStr}.xlsx` : `유지보수일정_${currentEditingSheetName || '개별'}_${dateStr}.xlsx`;
        const blob = new Blob([await newWb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fileName; a.click();
    }
