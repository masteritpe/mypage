// === ShellCop 이슈 현황관리 / SSR 이슈관리 ===
    async function saveRequestData() {
        const rows = document.getElementById('request-tbody').querySelectorAll('tr');
        const data = Array.from(rows).map(tr => {
            const tds = tr.querySelectorAll('td');
            const catInput = tds[3].querySelector('input');
            return { 
                no: tds[0].innerHTML.trim(), 
                date: tds[1].innerHTML.trim(), 
                requester: tds[2].innerHTML.trim(), 
                category: catInput ? catInput.value.trim() : tds[3].innerText.trim(), 
                issue: tds[4].innerHTML.trim(), 
                desiredDate: tds[5].innerHTML.trim(), 
                review: tds[6].innerHTML.trim(), 
                targetDate: tds[7].innerHTML.trim(), 
                details: tds[8].innerHTML.trim(), 
                status: tds[9].innerText.trim(),
                solutionImp: tds[10].innerHTML.trim(),
                confirmer: tds[11].innerHTML.trim()
            };
        });
        await saveToDB('tables', { id: 'request', data: data });
        updateRequestStats();
    }

    async function saveSsrData() {
        const rows = document.getElementById('ssr-tbody').querySelectorAll('tr');
        const data = Array.from(rows).map(tr => {
            const tds = tr.querySelectorAll('td');
            return { 
                no: tds[0].innerHTML.trim(), 
                date: tds[1].innerHTML.trim(), 
                status: tds[2].innerText.trim(),
                title: tds[3].innerHTML.trim(), 
                details: tds[4].innerHTML.trim(), 
                note: tds[5].innerHTML.trim(), 
                manager: tds[6].innerHTML.trim(), 
                progress: tds[7].innerHTML.trim(), 
                plan: tds[8].innerHTML.trim(), 
                result: tds[9].innerHTML.trim()
            };
        });
        await saveToDB('tables', { id: 'ssr_request', data: data });
        updateSsrStats();
    }

    function toggleBadge(el, types, classes) {
        let current = el.innerText.trim(); let idx = types.indexOf(current);
        idx = (idx + 1) % types.length;
        el.innerText = types[idx]; el.className = 'badge ' + classes[idx];
        forceSaveAll(false); 
    }

    function filterRequest(status, cardEl, tbodyId) {
        const rows = document.getElementById(tbodyId).querySelectorAll('tr');
        const statusColIdx = tbodyId === 'ssr-tbody' ? 2 : 9;

        rows.forEach(tr => {
            if (tr.children.length < (tbodyId === 'ssr-tbody' ? 10 : 11)) return; 
            const rowStatus = tr.querySelectorAll('td')[statusColIdx].innerText.trim();
            if (status === 'all' || rowStatus === status) {
                tr.style.display = '';
            } else {
                tr.style.display = 'none';
            }
        });

        const tabId = tbodyId === 'ssr-tbody' ? '#tab-ssr' : '#tab-request';
        document.querySelectorAll(`${tabId} .status-card`).forEach(c => c.classList.remove('active'));
        if(cardEl) cardEl.classList.add('active');
    }

    function addRequestRow(rowData = {no:'', date:'', requester:'', category:'', issue:'', desiredDate:'', review:'', targetDate:'', details:'', status:'검토중', solutionImp:'', confirmer:''}) {
        const tbody = document.getElementById('request-tbody'); const tr = document.createElement('tr');
        let badgeClass = 'badge-blue'; 
        if(rowData.status === '진행중') badgeClass = 'badge-yellow'; 
        else if(rowData.status === '확인필요') badgeClass = 'badge-red'; 
        else if(rowData.status === '완료') badgeClass = 'badge-green';
        
        tr.innerHTML = `
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:center;">${rowData.no || ''}</td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:center;">${rowData.date || ''}</td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:center;">${rowData.requester || ''}</td>
        <td style="text-align:center; padding:0;"><input type="text" list="category-list" value="${rowData.category || ''}" spellcheck="false" style="width:100%; height:40px; border:1px solid transparent; text-align:center; background:transparent; font-family:inherit; font-size:14px; outline:none; border-radius:4px;" onfocus="this.style.background='#fff'; this.style.borderColor='var(--accent)';" onblur="this.style.background='transparent'; this.style.borderColor='transparent';"></td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:left; white-space:pre-wrap; line-height:1.6;">${rowData.issue || ''}</td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:center;">${rowData.desiredDate || ''}</td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:center;">${rowData.review || ''}</td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:center;">${rowData.targetDate || ''}</td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:left; white-space:pre-wrap; line-height:1.6;">${rowData.details || ''}</td>
        <td style="text-align:center;"><span class="badge ${badgeClass}" onclick="toggleBadge(this, ['검토중','진행중','확인필요','완료'], ['badge-blue','badge-yellow','badge-red','badge-green']); updateRequestStats();">${rowData.status || '검토중'}</span></td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:center;">${rowData.solutionImp || ''}</td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:center;">${rowData.confirmer || ''}</td>
        <td style="text-align:center;" class="no-print"><button class="btn btn-danger" style="height:28px; padding:0 8px; font-size:13px;" onclick="this.closest('tr').remove(); forceSaveAll(false); updateRequestStats();"><i class="fas fa-trash"></i></button></td>`;
        tbody.appendChild(tr);
        applyLockState();
    }

	function addSsrRow(rowData = {no:'', date:'', status:'연구소 확인중', title:'', details:'', note:'', manager:'', progress:'', plan:'', result:''}) {
        const tbody = document.getElementById('ssr-tbody'); const tr = document.createElement('tr');
        let badgeClass = 'badge-yellow'; 
        if(rowData.status === '완료') badgeClass = 'badge-green';
        else if(rowData.status === '패치예정') badgeClass = 'badge-blue';
        else if(rowData.status === '패치필요') badgeClass = 'badge-red';
        
        tr.innerHTML = `
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:center;">${rowData.no || ''}</td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:center;">${rowData.date || ''}</td>
        <td style="text-align:center;"><span class="badge ${badgeClass}" onclick="toggleBadge(this, ['연구소 확인중','패치필요','패치예정','완료'], ['badge-yellow','badge-red','badge-blue','badge-green']); updateSsrStats();">${rowData.status || '연구소 확인중'}</span></td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:left; white-space:pre-wrap; line-height:1.6;">${rowData.title || ''}</td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:left; white-space:pre-wrap; line-height:1.6;">${rowData.details || ''}</td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:left; white-space:pre-wrap; line-height:1.6;">${rowData.note || ''}</td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:center;">${rowData.manager || ''}</td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:left; white-space:pre-wrap; line-height:1.6;">${rowData.progress || ''}</td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:left; white-space:pre-wrap; line-height:1.6;">${rowData.plan || ''}</td>
        <td class="editable-cell" contenteditable="true" spellcheck="false" style="text-align:left; white-space:pre-wrap; line-height:1.6;">${rowData.result || ''}</td>
        <td style="text-align:center;" class="no-print"><button class="btn btn-danger" style="height:28px; padding:0 8px; font-size:13px;" onclick="this.closest('tr').remove(); forceSaveAll(false); updateSsrStats();"><i class="fas fa-trash"></i></button></td>`;
        tbody.appendChild(tr);
        applyLockState();
    }

    function updateRequestStats() {
        const rows = document.getElementById('request-tbody').querySelectorAll('tr');
        let rev = 0, ing = 0, chk = 0, done = 0;
        rows.forEach(tr => { 
            if(tr.children.length < 11) return;
            const status = tr.querySelectorAll('td')[9].innerText.trim(); 
            if(status === '검토중') rev++; 
            else if(status === '진행중') ing++; 
            else if(status === '확인필요') chk++; 
            else if(status === '완료') done++; 
        });
        document.getElementById('req-total').innerText = rev + ing + chk + done; 
        document.getElementById('req-rev').innerText = rev; 
        document.getElementById('req-ing').innerText = ing; 
        document.getElementById('req-chk').innerText = chk;
        document.getElementById('req-done').innerText = done;
        
        const activeCard = document.querySelector('#tab-request .status-card.active');
        if(activeCard) activeCard.click();
    }

	function updateSsrStats() {
        const rows = document.getElementById('ssr-tbody').querySelectorAll('tr');
        let total = 0, research = 0, patchNeed = 0, patch = 0, done = 0;
        rows.forEach(tr => { 
            if(tr.children.length < 10) return;
            total++;
            const status = tr.querySelectorAll('td')[2].innerText.trim(); 
            if(status === '연구소 확인중') research++; 
            else if(status === '패치필요') patchNeed++;
            else if(status === '패치예정') patch++; 
            else if(status === '완료') done++; 
        });
        document.getElementById('ssr-total').innerText = total; 
        document.getElementById('ssr-research').innerText = research; 
        document.getElementById('ssr-patch-need').innerText = patchNeed;
        document.getElementById('ssr-patch').innerText = patch;
        document.getElementById('ssr-done').innerText = done;
        
        const activeCard = document.querySelector('#tab-ssr .status-card.active');
        if(activeCard) activeCard.click();
    }

    async function downloadRequestTemplate() {
        const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('이슈현황_양식');
        ws.columns = [
            { header: '번호', width: 8 }, { header: '요청날짜', width: 15 }, { header: '요청자', width: 15 },
            { header: '분류', width: 15 }, { header: '이슈(요청사항)', width: 40 }, { header: '완료 희망 일자', width: 15 },
            { header: '검토 확인', width: 15 }, { header: '패치적용날짜', width: 15 }, { header: '처리 진행 내용', width: 40 },
            { header: '진행상태', width: 15 }, { header: '솔루션 개선필요사항', width: 25 }, { header: '확인자', width: 15 }
        ];
        ws.getRow(1).eachCell((c) => { 
            c.fill={type:'pattern', pattern:'solid', fgColor:{argb:'FF70AD47'}}; 
            c.font={color:{argb:'FFFFFFFF'}, bold:true}; 
            c.alignment={horizontal:'center'}; 
            c.border={top:{style:'thin'},left:{style:'thin'},bottom:{style:'thin'},right:{style:'thin'}}; 
        });
        
        ws.dataValidations.add('D2:D9999', { type: 'list', allowBlank: true, formulae: ['"개선 사항,기능 개선,기능 이슈(관리 서버),기능 이슈(관리서버),기타,취약점 조치"'] });
        ws.dataValidations.add('J2:J9999', { type: 'list', allowBlank: true, formulae: ['"검토중,진행중,확인필요,완료"'] });
        ws.addRow(['1', '2026.10.07', '홍길동', '기능 개선', '샘플 요청사항 내역입니다.', '-', '-', '-', '내부 검토 진행중', '검토중', '-', '이방어']);
        const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '이슈현황관리_양식.xlsx'; a.click();
    }

    document.getElementById('excel-upload-request').addEventListener('change', async function(e) {
        const file = e.target.files[0]; if (!file) return;
        const reader = new FileReader();
        reader.onload = async (event) => {
            const wb = new ExcelJS.Workbook(); await wb.xlsx.load(event.target.result); const ws = wb.worksheets[0]; const tbody = document.getElementById('request-tbody'); tbody.innerHTML = '';
            ws.eachRow((row, rNumber) => {
                if(rNumber > 1) { 
                    const rowData = {
                        no: getCellValueHTML(row.getCell(1)), date: getCellValueHTML(row.getCell(2)), requester: getCellValueHTML(row.getCell(3)), category: getCellValueHTML(row.getCell(4)),
                        issue: getCellValueHTML(row.getCell(5)), desiredDate: getCellValueHTML(row.getCell(6)), review: getCellValueHTML(row.getCell(7)), targetDate: getCellValueHTML(row.getCell(8)),
                        details: getCellValueHTML(row.getCell(9)), status: getCellValue(row.getCell(10)) || '검토중', solutionImp: getCellValueHTML(row.getCell(11)), confirmer: getCellValueHTML(row.getCell(12))
                    };
                    if (rowData.issue || rowData.requester || rowData.no) addRequestRow(rowData);
                }
            });
            if(tbody.children.length === 0) addRequestRow(); saveRequestData(); showToast('이슈 현황 엑셀이 로드되었습니다.');
        }; reader.readAsArrayBuffer(file); e.target.value = '';
    });
    
    async function exportRequestExcel() {
        saveRequestData(); const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('이슈현황');
        ws.columns = [
            { header: '번호', width: 8 }, { header: '요청날짜', width: 15 }, { header: '요청자', width: 15 }, { header: '분류', width: 15 }, { header: '이슈(요청사항)', width: 40 }, 
            { header: '완료 희망 일자', width: 15 }, { header: '검토 확인', width: 15 }, { header: '패치적용날짜', width: 15 }, { header: '처리 진행 내용', width: 40 }, 
            { header: '진행상태', width: 15 }, { header: '솔루션 개선필요사항', width: 25 }, { header: '확인자', width: 15 }
        ];
        ws.getRow(1).eachCell((c) => { 
            c.fill={type:'pattern', pattern:'solid', fgColor:{argb:'FF70AD47'}}; 
            c.font={color:{argb:'FFFFFFFF'}, bold:true}; 
            c.alignment={horizontal:'center'}; 
            c.border={top:{style:'thin'},left:{style:'thin'},bottom:{style:'thin'},right:{style:'thin'}}; 
        });
        document.getElementById('request-tbody').querySelectorAll('tr').forEach(tr => {
            const tds = tr.querySelectorAll('td'); if(tds.length >= 12) {
                const catInput = tds[3].querySelector('input'); const categoryVal = catInput ? catInput.value.trim() : tds[3].innerText.trim();
                ws.addRow([ tds[0].innerText.trim(), tds[1].innerText.trim(), tds[2].innerText.trim(), categoryVal, tds[4].innerText.trim(), tds[5].innerText.trim(), tds[6].innerText.trim(), tds[7].innerText.trim(), tds[8].innerText.trim(), tds[9].innerText.trim(), tds[10].innerText.trim(), tds[11].innerText.trim() ]);
            }
        });
        const dateStr = new Date().toISOString().slice(0,10).replace(/-/g, ''); const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `ShellCop이슈현황관리_${dateStr}.xlsx`; a.click();
    }

    async function downloadSsrTemplate() {
        const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('SSR이슈_양식');
        ws.columns = [
            { header: 'No.', width: 8 }, { header: '안건번호', width: 12 }, { header: '상태', width: 15 },
            { header: '제목(요약)', width: 25 }, { header: '상세내용', width: 40 }, { header: '비고', width: 15 },
            { header: '확인자', width: 15 }, { header: '현재 확인된 사항', width: 35 }, { header: '조치예정일자', width: 35 },
            { header: '조치지연사유', width: 25 }
        ];
        ws.getRow(1).eachCell((c) => { 
            c.fill={type:'pattern', pattern:'solid', fgColor:{argb:'FF70AD47'}}; 
            c.font={color:{argb:'FFFFFFFF'}, bold:true}; 
            c.alignment={horizontal:'center'}; 
            c.border={top:{style:'thin'},left:{style:'thin'},bottom:{style:'thin'},right:{style:'thin'}}; 
        });
        
		ws.dataValidations.add('C2:C9999', { type: 'list', allowBlank: true, formulae: ['"연구소 확인중,패치필요,패치예정,완료"'] });
        ws.addRow(['1', '260210_4', '연구소 확인중', '샘플 SSR 이슈입니다.', '상세 내용을 기입하세요.', '-', '개발팀', '원인 분석 완료', '10월 중순 패치 예정', '-']);
        
        const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'SSR이슈관리_양식.xlsx'; a.click();
    }

    document.getElementById('excel-upload-ssr').addEventListener('change', async function(e) {
        const file = e.target.files[0]; if (!file) return;
        const reader = new FileReader();
        reader.onload = async (event) => {
            const wb = new ExcelJS.Workbook(); await wb.xlsx.load(event.target.result);
            const ws = wb.worksheets[0]; 
            const tbody = document.getElementById('ssr-tbody');
            tbody.innerHTML = '';
            
            ws.eachRow((row, rNumber) => {
                if(rNumber > 1) {
                    const rowData = {
                        no: getCellValueHTML(row.getCell(1)),
                        date: getCellValueHTML(row.getCell(2)),
                        status: getCellValueHTML(row.getCell(3)) || '연구소 확인중', 
                        title: getCellValueHTML(row.getCell(4)),
                        details: getCellValueHTML(row.getCell(5)),
                        note: getCellValueHTML(row.getCell(6)),
                        manager: getCellValueHTML(row.getCell(7)),
                        progress: getCellValueHTML(row.getCell(8)),
                        plan: getCellValueHTML(row.getCell(9)),
                        result: getCellValueHTML(row.getCell(10))
                    };
                    
                    rowData.status = stripHTML(rowData.status);

                    if (rowData.title || rowData.details || rowData.no) {
                        addSsrRow(rowData);
                    }
                }
            });
            if(tbody.children.length === 0) addSsrRow();
            
            saveSsrData();
            showToast('SSR 이슈 엑셀이 로드되었습니다.');
        };
        reader.readAsArrayBuffer(file);
        e.target.value = '';
    });

    async function exportSsrExcel() {
        saveSsrData();
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet('SSR이슈');
        ws.columns = [
            { header: 'No.', width: 8 }, { header: '안건번호', width: 12 }, { header: '상태', width: 15 },
            { header: '제목(요약)', width: 25 }, { header: '상세내용', width: 40 }, { header: '비고', width: 15 },
            { header: '확인자', width: 15 }, { header: '현재 확인된 사항', width: 35 }, { header: '조치예정일자', width: 35 },
            { header: '조치지연사유', width: 25 }
        ];
        ws.getRow(1).eachCell((c) => { 
            c.fill={type:'pattern', pattern:'solid', fgColor:{argb:'FF70AD47'}}; 
            c.font={color:{argb:'FFFFFFFF'}, bold:true}; 
            c.alignment={horizontal:'center'}; 
            c.border={top:{style:'thin'},left:{style:'thin'},bottom:{style:'thin'},right:{style:'thin'}}; 
        });
        
		ws.dataValidations.add('C2:C9999', { type: 'list', allowBlank: true, formulae: ['"연구소 확인중,패치필요,패치예정,완료"'] });

        document.getElementById('ssr-tbody').querySelectorAll('tr').forEach(tr => {
            const tds = tr.querySelectorAll('td');
            if(tds.length >= 10) {
                ws.addRow([
                    tds[0].innerText.trim(), tds[1].innerText.trim(), tds[2].innerText.trim(),
                    tds[3].innerText.trim(), tds[4].innerText.trim(), tds[5].innerText.trim(),
                    tds[6].innerText.trim(), tds[7].innerText.trim(), tds[8].innerText.trim(),
                    tds[9].innerText.trim()
                ]);
            }
        });
        
        ws.eachRow((row, rNumber) => {
            if(rNumber > 1) {
                row.eachCell((c) => {
                    c.border={top:{style:'thin'},left:{style:'thin'},bottom:{style:'thin'},right:{style:'thin'}};
                    c.alignment = { vertical: 'middle', wrapText: true };
                });
            }
        });

        const dateStr = new Date().toISOString().slice(0,10).replace(/-/g, '');
        const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `SSR이슈관리_${dateStr}.xlsx`; a.click();
    }
