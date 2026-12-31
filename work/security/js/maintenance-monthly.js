// === 월별 관리 사항 / 월별 체크 사항 ===
let currentMonthlyPageName = '기본월';
let currentMonthlyCheckPageName = '기본월';

    // ==========================================
    // === 월별 관리 사항 페이지 로직 시작 ===
    // ==========================================

    // (1) 페이지 선택 이벤트
    document.getElementById('monthly-page-selector').addEventListener('change', async function(e) {
        if(e.target.value) { 
            await saveMonthlyData();  // <== await 추가
            loadMonthlyPageFromDB(e.target.value); 
        }
    });

	// (2) 데이터 저장 (페이지 단위)
    async function saveMonthlyData() {
        if (!currentMonthlyPageName || currentMonthlyPageName === 'ALL') return; 
        const rows = document.getElementById('monthly-tbody').querySelectorAll('tr');
        const data = Array.from(rows).map(tr => {
            const tds = tr.querySelectorAll('td');
            if(tds.length >= 18) {
                return Array.from(tds).slice(0, 17).map(td => td.innerHTML.trim());
            }
            return null;
        }).filter(Boolean);

        // 비동기 처리 대기 추가
        await saveToDB('tables', { id: 'monthly_page_' + currentMonthlyPageName, pageName: currentMonthlyPageName, data: data });
        updateMonthlyFilterOptions();
    }

    // (3) 데이터 로드 (페이지 단위)
    async function loadMonthlyPageFromDB(pageName) {
        currentMonthlyPageName = pageName;
        document.getElementById('monthly-page-selector').value = pageName;

        // '전체 페이지 보기' 시에는 행 추가 버튼 숨김 (조회 전용)
        const addBtn = document.querySelector('button[onclick="addMonthlyRow()"]');
        if (addBtn) addBtn.style.display = pageName === 'ALL' ? 'none' : 'inline-flex';

        document.getElementById('monthly-tbody').innerHTML = '';

        if (pageName === 'ALL') {
            const allTables = await getAllFromDB('tables');
            const pages = allTables.filter(t => t.id && t.id.startsWith('monthly_page_'));
            let hasData = false;
            pages.forEach(p => {
                if (p.data && p.data.length > 0) {
                    p.data.forEach(d => addMonthlyRow(d));
                    hasData = true;
                }
            });
            if (!hasData) addMonthlyRow();
        } else {
            const res = await getFromDB('tables', 'monthly_page_' + pageName);
            if (res && res.data && res.data.length > 0) {
                res.data.forEach(d => addMonthlyRow(d));
            } else {
                addMonthlyRow(); // 빈 행 1개 기본 생성
            }
        }
        
        updateMonthlyFilterOptions();
        // 페이지 로드 후 현재 유지되어 있는 시스템 필터에 맞춰 즉시 필터링 적용
        filterMonthlyTable(); 
        applyLockState();
    }

    // (4) 새 페이지 생성 모달 제어
    function addNewMonthlyPage() { 
        document.getElementById('new-monthly-page-name').value = ''; 
        document.getElementById('monthly-page-create-modal').classList.add('active'); 
    }
    function closeMonthlyPageCreateModal() { 
        document.getElementById('monthly-page-create-modal').classList.remove('active'); 
    }
    async function confirmAddNewMonthlyPage() {
        saveMonthlyData(); 
        const pageName = document.getElementById('new-monthly-page-name').value.trim();

        if (!pageName) return alert("페이지 이름을 입력해주세요.");

        const existing = await getFromDB('tables', 'monthly_page_' + pageName);
        if (existing) return alert('이미 존재하는 페이지입니다.');

        await saveToDB('tables', { id: 'monthly_page_' + pageName, pageName: pageName, data: [] });
        await refreshMonthlyPageSelector(pageName);

        showToast(`'${pageName}' 관리 페이지가 생성되었습니다.`);
        closeMonthlyPageCreateModal();
        loadMonthlyPageFromDB(pageName);
    }

	// (5) 셀렉트 박스 갱신
    async function refreshMonthlyPageSelector(selectVal) {
        const all = await getAllFromDB('tables');
        const pages = all.filter(t => t.id && t.id.startsWith('monthly_page_')).sort((a,b) => a.pageName.localeCompare(b.pageName));
        const sel = document.getElementById('monthly-page-selector'); 
        
        // 작업 페이지 필터에 전체 선택 추가
        sel.innerHTML = '<option value="ALL" style="font-weight:bold; color:var(--accent);">전체 페이지 보기</option>';
        
        pages.forEach(p => { 
            const op = document.createElement('option'); 
            op.value = p.pageName; 
            op.textContent = p.pageName; 
            sel.appendChild(op); 
        });
        if(selectVal) sel.value = selectVal;
    }

    // (6) 페이지 관리 모달 (수정/삭제)
    async function openMonthlyPageManagerModal() {
        saveMonthlyData();
        const all = await getAllFromDB('tables');
        const pages = all.filter(t => t.id && t.id.startsWith('monthly_page_')).sort((a,b) => a.pageName.localeCompare(b.pageName));
        const sel = document.getElementById('manage-monthly-page-selector'); 
        sel.innerHTML = '';

        if (pages.length === 0) return alert("관리할 페이지가 없습니다.");

        pages.forEach(p => { 
            const op = document.createElement('option'); 
            op.value = p.pageName; 
            op.textContent = p.pageName; 
            sel.appendChild(op); 
        });
        sel.value = currentMonthlyPageName; 
        document.getElementById('manage-monthly-page-name').value = currentMonthlyPageName;
        document.getElementById('monthly-page-manager-modal').classList.add('active');
    }
    function closeMonthlyPageManagerModal() { 
        document.getElementById('monthly-page-manager-modal').classList.remove('active'); 
    }
    async function deleteSelectedMonthlyPage() {
        const target = document.getElementById('manage-monthly-page-selector').value;
        if(!target) return;
        if(!confirm(`정말로 '${target}' 페이지를 삭제하시겠습니까?`)) return;

        const tx = db.transaction('tables', 'readwrite'); 
        tx.objectStore('tables').delete('monthly_page_' + target);

        tx.oncomplete = async () => {
            showToast(`'${target}' 페이지가 삭제되었습니다.`);
            closeMonthlyPageManagerModal();
            const all = await getAllFromDB('tables');
            const pages = all.filter(t => t.id && t.id.startsWith('monthly_page_'));

            if(pages.length > 0) { 
                await refreshMonthlyPageSelector(pages[0].pageName); 
                loadMonthlyPageFromDB(pages[0].pageName); 
            } else { 
                await saveToDB('tables', {id:'monthly_page_기본월', pageName:'기본월', data:[]}); 
                await refreshMonthlyPageSelector('기본월'); 
                loadMonthlyPageFromDB('기본월'); 
            }
        };
    }
    async function renameSelectedMonthlyPage() {
        const oldN = document.getElementById('manage-monthly-page-selector').value;
        const newN = document.getElementById('manage-monthly-page-name').value.trim();
        if(oldN === newN || !newN) return;

        const existing = await getFromDB('tables', 'monthly_page_' + newN);
        if(existing) return alert('이미 존재하는 이름입니다.');

        const data = await getFromDB('tables', 'monthly_page_' + oldN);
        data.id = 'monthly_page_' + newN; 
        data.pageName = newN;

        const tx = db.transaction('tables', 'readwrite'); 
        tx.objectStore('tables').delete('monthly_page_' + oldN); 
        tx.objectStore('tables').put(data);

        tx.oncomplete = async () => { 
            showToast(`이름이 '${newN}'(으)로 변경되었습니다.`);
            closeMonthlyPageManagerModal(); 
            await refreshMonthlyPageSelector(newN); 
            loadMonthlyPageFromDB(newN); 
        };
    }

    // (7) 시스템 필터 기능 (점검월은 페이지 단위이므로 시스템만 필터링)
    function updateMonthlyFilterOptions() {
        const rows = document.getElementById('monthly-tbody').querySelectorAll('tr');
        const sysSet = new Set();
        rows.forEach(tr => { 
            const sysName = stripHTML(tr.cells[0].innerHTML).trim(); 
            if(sysName) sysSet.add(sysName); 
        });

        const filter = document.getElementById('monthly-system-filter'); 
        const currentVal = filter.value;
        filter.innerHTML = '<option value="ALL">전체 시스템 보기</option>';

        Array.from(sysSet).forEach(sys => { 
            const op = document.createElement('option'); 
            op.value = sys; 
            op.textContent = sys; 
            filter.appendChild(op); 
        });
        filter.value = sysSet.has(currentVal) ? currentVal : "ALL";
    }
  
    // (8) 월별 관리 사항 새 행 추가 함수
    function addMonthlyRow(data = Array(17).fill('')) {
        const tbody = document.getElementById('monthly-tbody'); 
        const tr = document.createElement('tr');

        // 17개의 데이터 컬럼 생성
        for(let i = 0; i < 17; i++) {
            const td = document.createElement('td');
            td.className = 'editable-cell'; 
            td.contentEditable = "true"; 
            td.setAttribute('spellcheck', 'false');
            td.innerHTML = data[i] || ''; 
            tr.appendChild(td);
        }

        // 관리(삭제) 버튼 컬럼 생성
        const delTd = document.createElement('td'); 
        delTd.className = 'no-print btn-edit-only'; 
        delTd.style.textAlign = 'center'; 
        delTd.innerHTML = `<button class="btn btn-danger" style="height:28px; padding:0 8px; font-size:13px;" onclick="this.closest('tr').remove(); saveMonthlyData(); forceSaveAll(false);"><i class="fas fa-trash"></i></button>`;

        tr.appendChild(delTd);
        tbody.appendChild(tr);
        applyLockState();
    }  
  
    function filterMonthlyTable() {
        const sys = document.getElementById('monthly-system-filter').value;
        document.getElementById('monthly-tbody').querySelectorAll('tr').forEach(tr => {
            tr.style.display = (sys === "ALL" || stripHTML(tr.cells[0].innerHTML).trim() === sys) ? '' : 'none';
        });
    }

    async function clearMonthlyData() {
        if(!confirm('정말로 월별 관리 사항 데이터를 초기화하시겠습니까?')) return;
        const tx = db.transaction('tables', 'readwrite');
        const store = tx.objectStore('tables');
        store.delete('monthly_manage');
        tx.oncomplete = () => {
            document.getElementById('monthly-tbody').innerHTML = '';
            addMonthlyRow();
            showToast('월별 관리 사항 데이터가 초기화되었습니다.');
        };
    }

    async function downloadMonthlyTemplate() {
        const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('월별관리사항');
        ws.columns = [
            { width: 25 }, { width: 15 }, { width: 20 }, { width: 15 }, { width: 15 }, 
            { width: 15 }, { width: 15 }, { width: 15 }, { width: 15 }, { width: 15 }, 
            { width: 15 }, { width: 15 }, { width: 15 }, { width: 15 }, { width: 30 }, 
            { width: 15 }, { width: 20 }
        ];
        
        ws.addRow(['정보보호시스템', '점검월', '세부내역', '협력사', '엔지니어', 'OS_기존', 'OS_신규', 'OS_일정', 'DB_기존', 'DB_신규', 'DB_일정', '미들웨어_기존', '미들웨어_신규', '미들웨어_일정', 'CVE-ID(PATCH)', 'PATCH_일정', '전달사항']);
        
        ws.getRow(1).eachCell((c) => { 
            c.fill={type:'pattern', pattern:'solid', fgColor:{argb:'FF70AD47'}}; 
            c.font={color:{argb:'FFFFFFFF'}, bold:true}; c.alignment={horizontal:'center'}; 
            c.border={top:{style:'thin'},left:{style:'thin'},bottom:{style:'thin'},right:{style:'thin'}}; 
        });

        ws.addRow(['서버 개인정보 검색', '2026년 10월', 'Server-i', '소만사', '홍길동', 'Ubuntu.22.04', 'Rocky 8.10', '10.25', 'PostgreSQL10.1', 'PostgreSQL10.1', '10.27', '', '', '', 'Linux Kernel CVE-2025-39682', '10.25', '']);
        
        const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '월별관리사항_양식.xlsx'; a.click();
    }

    document.getElementById('excel-upload-monthly').addEventListener('change', async function(e) {
        const file = e.target.files[0]; if (!file) return;
        const reader = new FileReader();
        reader.onload = async (event) => {
            const wb = new ExcelJS.Workbook(); await wb.xlsx.load(event.target.result); 
            const ws = wb.worksheets[0]; 
            const tbody = document.getElementById('monthly-tbody'); tbody.innerHTML = '';
            
            ws.eachRow((row, rNumber) => {
                if(rNumber > 1) { 
                    let rData = [];
                    for(let i=1; i<=17; i++) { rData.push(getCellValueHTML(row.getCell(i)) || ''); }
                    if (rData.join('').trim() !== '') addMonthlyRow(rData);
                }
            });
            
            if(tbody.children.length === 0) addMonthlyRow(); 
            saveMonthlyData(); 
            showToast('월별 관리 사항 엑셀이 로드되었습니다.');
        }; 
        reader.readAsArrayBuffer(file); e.target.value = '';
    });

    async function exportMonthlyExcel() {
        saveMonthlyData(); 
        const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('월별관리사항');
        
        ws.addRow(['정보보호시스템', '점검월', '세부내역', '협력사', '엔지니어', 'OS_기존', 'OS_신규', 'OS_일정', 'DB_기존', 'DB_신규', 'DB_일정', '미들웨어_기존', '미들웨어_신규', '미들웨어_일정', 'CVE-ID(PATCH)', 'PATCH_일정', '전달사항']);
        
        ws.getRow(1).eachCell((c) => { 
            c.fill={type:'pattern', pattern:'solid', fgColor:{argb:'FF70AD47'}}; 
            c.font={color:{argb:'FFFFFFFF'}, bold:true}; c.alignment={horizontal:'center'}; 
            c.border={top:{style:'thin'},left:{style:'thin'},bottom:{style:'thin'},right:{style:'thin'}}; 
        });
        
        document.getElementById('monthly-tbody').querySelectorAll('tr').forEach(tr => {
            const tds = tr.querySelectorAll('td'); 
            if(tds.length >= 17) {
                let rData = [];
                for(let i=0; i<17; i++) rData.push(tds[i].innerText.trim());
                ws.addRow(rData);
            }
        });
        
        const dateStr = new Date().toISOString().slice(0,10).replace(/-/g, ''); 
        const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); 
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `월별관리사항_${dateStr}.xlsx`; a.click();
    }

    // === 월별 관리 사항 분할 출력 기능 추가 ===
    function printMonthlyManage() {
        let printDiv = document.getElementById('monthly-print-container');
        if (!printDiv) {
            printDiv = document.createElement('div');
            printDiv.id = 'monthly-print-container';
            document.body.appendChild(printDiv);
        }
        printDiv.innerHTML = '';

        const tbodyRows = document.getElementById('monthly-tbody').rows;
        
        let html = `
        <div class="print-page" style="page-break-after: always; width: 100%; margin-bottom: 20px;">
            <div class="print-header" style="text-align:center; margin-bottom:15px;">
                <h1 style="font-size:18pt; margin-bottom:5px;">월별 관리 사항 이력</h1>
                <p style="font-size:10pt; color:#555;">정보보호시스템 별 EOS 및 패치 관리 현황 (페이지 1/2)</p>
            </div>
            <table class="data-table" style="width: 100%; border-collapse: collapse; font-size: 9pt; border: 1px solid #000; table-layout: auto;">
                <thead>
                    <tr>
                        <th rowspan="2" style="border:1px solid #000; padding:6px; background:#f1f5f9; -webkit-print-color-adjust:exact;">정보보호시스템</th>
                        <th rowspan="2" style="border:1px solid #000; padding:6px; background:#f1f5f9; -webkit-print-color-adjust:exact;">점검월</th>
                        <th colspan="3" style="border:1px solid #000; padding:6px; background:#e0f2fe; -webkit-print-color-adjust:exact;">기본정보</th>
                        <th colspan="6" style="border:1px solid #000; padding:6px; background:#fef08a; -webkit-print-color-adjust:exact;">EOS/UPGRADE</th>
                    </tr>
                    <tr>
                        <th style="border:1px solid #000; padding:6px; background:#e0f2fe; -webkit-print-color-adjust:exact;">세부내역</th>
                        <th style="border:1px solid #000; padding:6px; background:#e0f2fe; -webkit-print-color-adjust:exact;">협력사</th>
                        <th style="border:1px solid #000; padding:6px; background:#e0f2fe; -webkit-print-color-adjust:exact;">엔지니어</th>
                        <th colspan="2" style="border:1px solid #000; padding:6px; background:#fef08a; -webkit-print-color-adjust:exact;">OS</th>
                        <th style="border:1px solid #000; padding:6px; background:#fef08a; -webkit-print-color-adjust:exact;">일정</th>
                        <th colspan="2" style="border:1px solid #000; padding:6px; background:#fef08a; -webkit-print-color-adjust:exact;">DB</th>
                        <th style="border:1px solid #000; padding:6px; background:#fef08a; -webkit-print-color-adjust:exact;">일정</th>
                    </tr>
                </thead>
                <tbody>
        `;
        
        Array.from(tbodyRows).forEach(tr => {
            if (tr.style.display === 'none') return; 
            html += `<tr>`;
            for (let i = 0; i <= 10; i++) {
                html += `<td style="border:1px solid #000; padding:6px; text-align:center;">${tr.cells[i].innerText}</td>`;
            }
            html += `</tr>`;
        });
        html += `</tbody></table></div>`;
        
        html += `
        <div class="print-page" style="width: 100%; margin-bottom: 20px;">
            <div class="print-header" style="text-align:center; margin-bottom:15px;">
                <h1 style="font-size:18pt; margin-bottom:5px;">월별 관리 사항 이력</h1>
                <p style="font-size:10pt; color:#555;">정보보호시스템 별 EOS 및 패치 관리 현황 (페이지 2/2)</p>
            </div>
            <table class="data-table" style="width: 100%; border-collapse: collapse; font-size: 9pt; border: 1px solid #000; table-layout: auto;">
                <thead>
                    <tr>
                        <th rowspan="2" style="border:1px solid #000; padding:6px; background:#f1f5f9; -webkit-print-color-adjust:exact;">정보보호시스템</th>
                        <th rowspan="2" style="border:1px solid #000; padding:6px; background:#f1f5f9; -webkit-print-color-adjust:exact;">점검월</th>
                        <th colspan="3" style="border:1px solid #000; padding:6px; background:#e0f2fe; -webkit-print-color-adjust:exact;">기본정보</th>
                        <th colspan="3" style="border:1px solid #000; padding:6px; background:#fef08a; -webkit-print-color-adjust:exact;">EOS/UPGRADE</th>
                        <th colspan="2" style="border:1px solid #000; padding:6px; background:#dcfce7; -webkit-print-color-adjust:exact;">PATCH</th>
                        <th rowspan="2" style="border:1px solid #000; padding:6px; background:#f1f5f9; -webkit-print-color-adjust:exact;">전달사항</th>
                    </tr>
                    <tr>
                        <th style="border:1px solid #000; padding:6px; background:#e0f2fe; -webkit-print-color-adjust:exact;">세부내역</th>
                        <th style="border:1px solid #000; padding:6px; background:#e0f2fe; -webkit-print-color-adjust:exact;">협력사</th>
                        <th style="border:1px solid #000; padding:6px; background:#e0f2fe; -webkit-print-color-adjust:exact;">엔지니어</th>
                        <th colspan="2" style="border:1px solid #000; padding:6px; background:#fef08a; -webkit-print-color-adjust:exact;">미들웨어</th>
                        <th style="border:1px solid #000; padding:6px; background:#fef08a; -webkit-print-color-adjust:exact;">일정</th>
                        <th style="border:1px solid #000; padding:6px; background:#dcfce7; -webkit-print-color-adjust:exact;">CVE-ID (내역)</th>
                        <th style="border:1px solid #000; padding:6px; background:#dcfce7; -webkit-print-color-adjust:exact;">일정</th>
                    </tr>
                </thead>
                <tbody>
        `;
        
        Array.from(tbodyRows).forEach(tr => {
            if (tr.style.display === 'none') return;
            html += `<tr>`;
            for (let i = 0; i <= 4; i++) {
                html += `<td style="border:1px solid #000; padding:6px; text-align:center;">${tr.cells[i].innerText}</td>`;
            }
            for (let i = 11; i <= 16; i++) {
                html += `<td style="border:1px solid #000; padding:6px; text-align:center;">${tr.cells[i].innerText}</td>`;
            }
            html += `</tr>`;
        });
        html += `</tbody></table></div>`;
        
        printDiv.innerHTML = html;
        
        document.body.classList.add('printing-monthly-manage');
        window.print();
        
        setTimeout(() => { document.body.classList.remove('printing-monthly-manage'); }, 100);
    }

	  // ==========================================
      // === 월별 체크 사항 전용 스크립트 기능 시작 ===
      // ==========================================
	  let currentMonthlyCheckCols = ['작성 여부'];
      let hideMonthlyCompletedRows = false;
      let hiddenMonthlyCheckCols = new Set();

      // 취약점 작성 -> 자료 취합 -> 연락처/기본 16종 순으로 기본 시스템 정보 추출
      async function getBaseSystemsForMonthlyCheck() {
          const allTables = await getAllFromDB('tables');

          // 1순위: 취약점 작성 (현재 선택 페이지 우선, 없으면 행이 있는 첫 페이지)
          const vulnPages = allTables
              .filter(t => t.id && t.id.startsWith('vuln_page_') && t.rows && t.rows.length > 0)
              .sort((a, b) => a.pageName.localeCompare(b.pageName, undefined, { numeric: true, sensitivity: 'base' }));

          const lastVulnPage = localStorage.getItem('last_vuln_page_name') || '';
          let targetVulnPage = vulnPages.find(p => p.pageName === lastVulnPage) || vulnPages[0];
          if (targetVulnPage && targetVulnPage.rows.length > 0) {
              const list = targetVulnPage.rows
                  .map((r, idx) => [
                      stripHTML(r.base?.[0] || '').trim() || String(idx + 1),
                      stripHTML(r.base?.[1] || '').trim(),
                      stripHTML(r.base?.[2] || '').trim(),
                      stripHTML(r.base?.[3] || '').trim(),
                      stripHTML(r.base?.[4] || '').trim()
                  ])
                  .filter(item => item[1] || item[2]);
              if (list.length > 0) return list;
          }

          // 2순위: 자료 취합 (현재 선택 페이지 우선, 없으면 행이 있는 첫 페이지)
          const gatherPages = allTables
              .filter(t => t.id && t.id.startsWith('data_gather_page_') && t.rows && t.rows.length > 0)
              .sort((a, b) => a.pageName.localeCompare(b.pageName, undefined, { numeric: true, sensitivity: 'base' }));

          let targetGatherPage = gatherPages.find(p => p.pageName === currentDataGatherPageName) || gatherPages[0];
          if (targetGatherPage && targetGatherPage.rows.length > 0) {
              const list = targetGatherPage.rows
                  .map((r, idx) => [
                      stripHTML(r.base?.[0] || '').trim() || String(idx + 1),
                      stripHTML(r.base?.[1] || '').trim(),
                      stripHTML(r.base?.[2] || '').trim(),
                      stripHTML(r.base?.[3] || '').trim(),
                      stripHTML(r.base?.[4] || '').trim()
                  ])
                  .filter(item => item[1] || item[2]);
              if (list.length > 0) return list;
          }

          // 3순위: 연락처(시스템별 담당자) 또는 기본 16개 시스템
          return getBaseSystemsFromContactsOrFixed();
      }

      // 기존 구버전 월별 체크 데이터(16컬럼 배열) 자동 변환
      function normalizeMonthlyCheckPageData(res) {
          if (!res) return { cols: ['작성 여부'], rows: [] };
          if (Array.isArray(res.rows)) {
              const cols = (Array.isArray(res.cols) && res.cols.length > 0) ? res.cols : ['작성 여부'];
              return { cols, rows: res.rows };
          }
          if (Array.isArray(res.data) && res.data.length > 0) {
              const rows = res.data.map((d, idx) => {
                  const rawStatus = stripHTML(d[6] || '').trim();
                  const mappedStatus = rawStatus === 'O' ? '작성완료' : (rawStatus === 'X' ? '미작성' : (rawStatus === 'N/A' ? '해당없음' : rawStatus));
                  return {
                      base: [
                          String(idx + 1),
                          stripHTML(d[0] || '').trim(),
                          stripHTML(d[2] || '').trim(),
                          stripHTML(d[3] || '').trim(),
                          stripHTML(d[4] || '').trim()
                      ],
                      checks: [mappedStatus],
                      note: stripHTML(d[15] || '').trim()
                  };
              }).filter(r => r.base[1] || r.base[2] || r.note);
              return { cols: ['작성 여부'], rows };
          }
          return { cols: ['작성 여부'], rows: [] };
      }

      function renderMonthlyCheckHeader(cols) {
          currentMonthlyCheckCols = [...cols];
          const theadRow = document.getElementById('monthly-check-thead').rows[0];
          // 고정 앞 5개(번호~엔지니어) + 뒤 2개(전달사항, 관리) = 7개 제외 동적 컬럼 초기화
          while (theadRow.cells.length > 7) {
              theadRow.deleteCell(5);
          }

          cols.forEach((colName, idx) => {
              const th = document.createElement('th');
              th.style.background = '#fef08a';
              th.style.minWidth = '130px';
              th.innerHTML = `
                  <div class="gather-col-header">
                      <span class="mc-col-title editable-cell" contenteditable="true" spellcheck="false" oninput="saveMonthlyCheckData()" style="padding:2px 4px; border-radius:4px;">${escapeHtmlText(colName)}</span>
                      <button type="button" class="gather-col-del no-print btn-edit-only" title="항목 삭제" onclick="removeMonthlyCheckColumn(${idx})"><i class="fas fa-times"></i></button>
                  </div>
              `;
              theadRow.insertBefore(th, theadRow.cells[theadRow.cells.length - 2]);
          });
      }

	 function getMonthlyCheckColumnsFromDOM() {
          const theadRow = document.getElementById('monthly-check-thead').rows[0];
          const cols = [];
          for (let i = 5; i < theadRow.cells.length - 2; i++) {
              const titleEl = theadRow.cells[i].querySelector('.mc-col-title');
              cols.push(titleEl ? titleEl.textContent.trim() : theadRow.cells[i].textContent.trim());
          }
          return cols.length > 0 ? cols : ['작성 여부'];
      }

      function createMonthlyCheckSelectTd(val = '') {
          const normalized = val === 'O' ? '작성완료' : (val === 'X' ? '미작성' : (val === 'N/A' ? '해당없음' : String(val || '').trim()));
          const isUnresolved = normalized === '미작성';
          const td = document.createElement('td');
          td.style.padding = '0';
          td.innerHTML = `
              <select class="status-select ${isUnresolved ? 'unresolved' : ''}" onchange="changeCheckColor(this)">
                  <option value="" ${normalized === '' ? 'selected' : ''}></option>
                  <option value="작성완료" ${normalized === '작성완료' ? 'selected' : ''}>작성완료</option>
                  <option value="미작성" ${normalized === '미작성' ? 'selected' : ''}>미작성</option>
                  <option value="해당없음" ${normalized === '해당없음' ? 'selected' : ''}>해당없음</option>
              </select>
          `;
          return td;
      }

      // (1) 페이지 선택 이벤트
      document.getElementById('monthly-check-page-selector').addEventListener('change', async function(e) {
          if (e.target.value) {
              await saveMonthlyCheckData();
              await loadMonthlyCheckPageFromDB(e.target.value);
          }
      });

      // (2) 데이터 저장 (페이지 단위)
      async function saveMonthlyCheckData() {
          if (!currentMonthlyCheckPageName || currentMonthlyCheckPageName === 'ALL') return;
          const cols = getMonthlyCheckColumnsFromDOM();
          currentMonthlyCheckCols = cols;

          const rows = Array.from(document.getElementById('monthly-check-tbody').querySelectorAll('tr')).map(tr => {
              const tds = tr.querySelectorAll('td');
              if (tds.length < 7) return null;
              const base = [];
              for (let i = 0; i < 5; i++) base.push(getPlainTextFromCell(tds[i]));

              const checks = [];
              for (let i = 0; i < cols.length; i++) {
                  const td = tds[5 + i];
                  const sel = td ? td.querySelector('select') : null;
                  checks.push(sel ? sel.value : (td ? getPlainTextFromCell(td) : ''));
              }

              const noteTd = tds[5 + cols.length];
              const note = noteTd ? getPlainTextFromCell(noteTd) : '';
              return { base, checks, note };
          }).filter(Boolean);

          await saveToDB('tables', {
              id: 'monthly_check_page_' + currentMonthlyCheckPageName,
              pageName: currentMonthlyCheckPageName,
              cols,
              rows
          });
          updateMonthlyCheckFilterOptions();
          updateMonthlyCheckProgress();
      }

      // 연결된 페이지(취약점 작성 / 자료 취합)에서 특정 시스템+세부내역의 모든 상태가 입력 완료되었는지 판별
      function isLinkedPageRowCompleted(pageObj, sysName, detailName) {
          if (!pageObj || !Array.isArray(pageObj.rows) || pageObj.rows.length === 0) return false;
          const targetSys = String(sysName || '').trim();
          const targetDetail = String(detailName || '').trim();
          if (!targetSys && !targetDetail) return false;

          const matchedRows = pageObj.rows.filter(r => {
              const rSys = stripHTML(r.base?.[1] || '').trim();
              const rDetail = stripHTML(r.base?.[2] || '').trim();
              return rSys === targetSys && rDetail === targetDetail;
          });
          if (matchedRows.length === 0) return false;

          const expectedCols = Array.isArray(pageObj.cols) ? pageObj.cols
              : (Array.isArray(pageObj.cves) ? pageObj.cves
              : (Array.isArray(pageObj.vulns) ? pageObj.vulns
              : (Array.isArray(pageObj.headers) ? pageObj.headers : null)));

          return matchedRows.every(r => {
              let valArr = r.statuses || r.vulns || r.values || r.checks || r.answers || r.items || r.cells;
              if (!Array.isArray(valArr)) {
                  const fallbackKey = Object.keys(r).find(k => k !== 'base' && Array.isArray(r[k]));
                  valArr = fallbackKey ? r[fallbackKey] : null;
              }
              if (!Array.isArray(valArr)) return false;

              const requiredLen = (expectedCols && expectedCols.length > 0) ? expectedCols.length : valArr.length;
              if (requiredLen === 0 || valArr.length < requiredLen) return false;

              for (let i = 0; i < requiredLen; i++) {
                  const cell = valArr[i];
                  const text = (cell && typeof cell === 'object')
                      ? stripHTML(String(cell.status ?? cell.value ?? cell.text ?? '')).trim()
                      : stripHTML(String(cell ?? '')).trim();
                  if (!text) return false;
              }
              return true;
          });
      }

      // 현재 월별 체크 테이블의 컬럼 중 연결된 페이지(취약점 작성/자료 취합)가 입력 완료된 경우 '작성완료' 자동 반영
      async function syncImportedPageCheckStatus() {
          if (!currentMonthlyCheckPageName || currentMonthlyCheckPageName === 'ALL') return false;

          const cols = getMonthlyCheckColumnsFromDOM();
          const allTables = await getAllFromDB('tables');
          const linkedPageMap = new Map();
          allTables.forEach(t => {
              if (t && t.id && (t.id.startsWith('vuln_page_') || t.id.startsWith('data_gather_page_')) && t.pageName) {
                  linkedPageMap.set(t.pageName, t);
              }
          });

          let changed = false;
          document.querySelectorAll('#monthly-check-tbody tr').forEach(tr => {
              const sysName = getPlainTextFromCell(tr.cells[1]);
              const detailName = getPlainTextFromCell(tr.cells[2]);

              cols.forEach((colName, idx) => {
                  const pageObj = linkedPageMap.get(colName);
                  if (!pageObj) return;

                  const sel = tr.cells[5 + idx]?.querySelector('select.status-select');
                  if (!sel) return;

                  if ((sel.value === '' || sel.value === '미작성') && isLinkedPageRowCompleted(pageObj, sysName, detailName)) {
                      sel.value = '작성완료';
                      sel.classList.remove('unresolved');
                      changed = true;
                  }
              });
          });

          if (changed) {
              await saveMonthlyCheckData();
          }
          return changed;
      }

      // (3) 데이터 로드 (페이지 단위)
	async function loadMonthlyCheckPageFromDB(pageName) {
          currentMonthlyCheckPageName = pageName;
          hiddenMonthlyCheckCols.clear();
          document.getElementById('monthly-check-page-selector').value = pageName;
          document.getElementById('print-subtitle-monthly-check').textContent =
              pageName === 'ALL' ? '[전체 페이지] 정보보호시스템 별 월별 작성 여부 관리 현황' : `[${pageName}] 정보보호시스템 별 월별 작성 여부 관리 현황`;

          // 전체 페이지 보기일 때는 편집 버튼 숨김
          const editBtns = [
			  'button[onclick="addMonthlyCheckRow()"]',
              'button[onclick="openMonthlyCheckColModal()"]',
              'button[onclick="loadBaseSystemsToMonthlyCheck()"]',
              'button[onclick="openMonthlyCheckPageImportModal()"]'
          ];
          editBtns.forEach(sel => {
              const el = document.querySelector(sel);
              if (el) el.style.display = pageName === 'ALL' ? 'none' : 'inline-flex';
          });

          const tbody = document.getElementById('monthly-check-tbody');
          tbody.innerHTML = '';

          if (pageName === 'ALL') {
              const allTables = await getAllFromDB('tables');
              const pages = allTables
                  .filter(t => t.id && t.id.startsWith('monthly_check_page_'))
                  .sort((a, b) => a.pageName.localeCompare(b.pageName, undefined, { numeric: true, sensitivity: 'base' }));

              const mergedCols = [];
              const normalizedPages = pages.map(p => {
                  const norm = normalizeMonthlyCheckPageData(p);
                  norm.cols.forEach(c => { if (!mergedCols.includes(c)) mergedCols.push(c); });
                  return { pageName: p.pageName, ...norm };
              });
              renderMonthlyCheckHeader(mergedCols.length > 0 ? mergedCols : ['작성 여부']);

              let rowIdx = 1;
              normalizedPages.forEach(p => {
                  p.rows.forEach(r => {
                      const alignedChecks = currentMonthlyCheckCols.map(c => {
                          const idx = p.cols.indexOf(c);
                          return idx !== -1 ? (r.checks[idx] || '') : '';
                      });
                      addMonthlyCheckRow({
                          base: [String(rowIdx++), r.base[1] || '', r.base[2] || '', r.base[3] || '', r.base[4] || ''],
                          checks: alignedChecks,
                          note: r.note ? `[${p.pageName}] ${r.note}` : `[${p.pageName}]`
                      });
                  });
              });
          } else {
              const res = await getFromDB('tables', 'monthly_check_page_' + pageName);
              const norm = normalizeMonthlyCheckPageData(res);
              renderMonthlyCheckHeader(norm.cols);

              if (norm.rows.length > 0) {
                  norm.rows.forEach(r => addMonthlyCheckRow(r));
              } else {
                  // 빈 페이지일 경우 취약점 작성/자료 취합 기본 시스템 자동 세팅
                  const baseSystems = await getBaseSystemsForMonthlyCheck();
                  baseSystems.forEach(b => {
                      addMonthlyCheckRow({ base: b, checks: currentMonthlyCheckCols.map(() => ''), note: '' });
                  });
                  await saveMonthlyCheckData();
              }
          }

          if (pageName !== 'ALL') {
              await syncImportedPageCheckStatus();
          }

		  applyMonthlyCheckColumnVisibility();
          updateMonthlyCheckFilterOptions();
          updateMonthlyCheckProgress();
          filterMonthlyCheckTable();
          applyLockState();
          setTimeout(syncTopScrollWidth, 100);
      }

      // (4) 새 페이지 생성 모달 제어
      function addNewMonthlyCheckPage() {
          document.getElementById('new-monthly-check-page-name').value = '';
          document.getElementById('monthly-check-page-create-modal').classList.add('active');
      }
      function closeMonthlyCheckPageCreateModal() {
          document.getElementById('monthly-check-page-create-modal').classList.remove('active');
      }
      async function confirmAddNewMonthlyCheckPage() {
          await saveMonthlyCheckData();
          const pageName = document.getElementById('new-monthly-check-page-name').value.trim();
          if (!pageName) return alert('페이지 이름을 입력해주세요.');

          const existing = await getFromDB('tables', 'monthly_check_page_' + pageName);
          if (existing) return alert('이미 존재하는 페이지입니다.');

          const baseSystems = await getBaseSystemsForMonthlyCheck();
          const cols = ['작성 여부'];
          const rows = baseSystems.map(b => ({ base: b, checks: [''], note: '' }));

          await saveToDB('tables', { id: 'monthly_check_page_' + pageName, pageName, cols, rows });
          await refreshMonthlyCheckPageSelector(pageName);

          showToast(`'${pageName}' 체크 페이지가 생성되었습니다.`);
          closeMonthlyCheckPageCreateModal();
          await loadMonthlyCheckPageFromDB(pageName);
      }

      // (5) 셀렉트 박스 갱신
      async function refreshMonthlyCheckPageSelector(selectVal) {
          const all = await getAllFromDB('tables');
          const pages = all
              .filter(t => t.id && t.id.startsWith('monthly_check_page_'))
              .sort((a, b) => a.pageName.localeCompare(b.pageName, undefined, { numeric: true, sensitivity: 'base' }));
          const sel = document.getElementById('monthly-check-page-selector');
          sel.innerHTML = '<option value="ALL" style="font-weight:bold; color:var(--accent);">전체 페이지 보기</option>';
          pages.forEach(p => {
              const op = document.createElement('option');
              op.value = p.pageName;
              op.textContent = p.pageName;
              sel.appendChild(op);
          });
          if (selectVal) sel.value = selectVal;
      }

      // (6) 페이지 관리 모달 (수정/삭제)
      async function openMonthlyCheckPageManagerModal() {
          await saveMonthlyCheckData();
          const all = await getAllFromDB('tables');
          const pages = all
              .filter(t => t.id && t.id.startsWith('monthly_check_page_'))
              .sort((a, b) => a.pageName.localeCompare(b.pageName, undefined, { numeric: true, sensitivity: 'base' }));
          const sel = document.getElementById('manage-monthly-check-page-selector');
          sel.innerHTML = '';
          if (pages.length === 0) return alert('관리할 페이지가 없습니다.');

          pages.forEach(p => {
              const op = document.createElement('option');
              op.value = p.pageName;
              op.textContent = p.pageName;
              sel.appendChild(op);
          });
          const targetVal = (currentMonthlyCheckPageName && currentMonthlyCheckPageName !== 'ALL') ? currentMonthlyCheckPageName : pages[0].pageName;
          sel.value = targetVal;
          document.getElementById('manage-monthly-check-page-name').value = targetVal;
          document.getElementById('monthly-check-page-manager-modal').classList.add('active');
      }
      function closeMonthlyCheckPageManagerModal() {
          document.getElementById('monthly-check-page-manager-modal').classList.remove('active');
      }
      async function deleteSelectedMonthlyCheckPage() {
          const target = document.getElementById('manage-monthly-check-page-selector').value;
          if (!target) return;
          if (!confirm(`정말로 '${target}' 페이지를 삭제하시겠습니까?`)) return;

          const tx = db.transaction('tables', 'readwrite');
          tx.objectStore('tables').delete('monthly_check_page_' + target);

          tx.oncomplete = async () => {
              showToast(`'${target}' 페이지가 삭제되었습니다.`);
              closeMonthlyCheckPageManagerModal();
              const all = await getAllFromDB('tables');
              const pages = all.filter(t => t.id && t.id.startsWith('monthly_check_page_'));

              if (pages.length > 0) {
                  await refreshMonthlyCheckPageSelector(pages[0].pageName);
                  await loadMonthlyCheckPageFromDB(pages[0].pageName);
              } else {
                  const baseSystems = await getBaseSystemsForMonthlyCheck();
                  await saveToDB('tables', {
                      id: 'monthly_check_page_기본월',
                      pageName: '기본월',
                      cols: ['작성 여부'],
                      rows: baseSystems.map(b => ({ base: b, checks: [''], note: '' }))
                  });
                  await refreshMonthlyCheckPageSelector('기본월');
                  await loadMonthlyCheckPageFromDB('기본월');
              }
          };
      }
      async function renameSelectedMonthlyCheckPage() {
          const oldN = document.getElementById('manage-monthly-check-page-selector').value;
          const newN = document.getElementById('manage-monthly-check-page-name').value.trim();
          if (oldN === newN || !newN) return;

          const existing = await getFromDB('tables', 'monthly_check_page_' + newN);
          if (existing) return alert('이미 존재하는 이름입니다.');

          const data = await getFromDB('tables', 'monthly_check_page_' + oldN);
          data.id = 'monthly_check_page_' + newN;
          data.pageName = newN;

          const tx = db.transaction('tables', 'readwrite');
          tx.objectStore('tables').delete('monthly_check_page_' + oldN);
          tx.objectStore('tables').put(data);

          tx.oncomplete = async () => {
              showToast(`이름이 '${newN}'(으)로 변경되었습니다.`);
              closeMonthlyCheckPageManagerModal();
              await refreshMonthlyCheckPageSelector(newN);
              await loadMonthlyCheckPageFromDB(newN);
          };
      }

      // (7) 동적 항목 추가 / 삭제 모달
      function openMonthlyCheckColModal() {
          const inp = document.getElementById('new-monthly-check-col-name');
          inp.value = '';
          document.getElementById('monthly-check-col-modal').classList.add('active');
          setTimeout(() => inp.focus(), 50);
      }
      function closeMonthlyCheckColModal() {
          document.getElementById('monthly-check-col-modal').classList.remove('active');
      }
      function confirmAddMonthlyCheckColumn() {
          const raw = document.getElementById('new-monthly-check-col-name').value.trim();
          const newCols = raw.split(',').map(s => s.trim()).filter(Boolean);
          if (newCols.length === 0) return alert('추가할 항목명을 입력해주세요.');

          const cols = getMonthlyCheckColumnsFromDOM();
          newCols.forEach(c => cols.push(c));
          renderMonthlyCheckHeader(cols);

          document.querySelectorAll('#monthly-check-tbody tr').forEach(tr => {
              newCols.forEach(() => {
                  const td = createMonthlyCheckSelectTd('');
                  tr.insertBefore(td, tr.cells[tr.cells.length - 2]);
              });
          });

          applyLockState();
          saveMonthlyCheckData();
          closeMonthlyCheckColModal();
          setTimeout(syncTopScrollWidth, 100);
          showToast(`${newCols.length}개 체크 항목이 추가되었습니다.`);
      }
      function removeMonthlyCheckColumn(colIdx) {
          const cols = getMonthlyCheckColumnsFromDOM();
          if (cols.length <= 1) return alert('최소 1개 이상의 체크 항목이 필요합니다.');
          const targetName = cols[colIdx] || '해당';
          if (!confirm(`'${targetName}' 항목과 입력된 상태를 삭제하시겠습니까?`)) return;

          cols.splice(colIdx, 1);
          document.querySelectorAll('#monthly-check-tbody tr').forEach(tr => {
              if (tr.cells[5 + colIdx]) tr.deleteCell(5 + colIdx);
          });
          renderMonthlyCheckHeader(cols);
          applyLockState();
          saveMonthlyCheckData();
          setTimeout(syncTopScrollWidth, 100);
      }

      // (8) 기본 시스템 목록 불러오기 (취약점 작성 / 자료 취합 기준)
      async function loadBaseSystemsToMonthlyCheck() {
          if (currentMonthlyCheckPageName === 'ALL') return;
          if (!confirm('취약점 작성/자료 취합 메뉴의 기본 시스템 정보로 현재 페이지 목록을 다시 불러오시겠습니까?\n(기존 입력 내용은 초기화됩니다.)')) return;

          const baseSystems = await getBaseSystemsForMonthlyCheck();
          const tbody = document.getElementById('monthly-check-tbody');
          tbody.innerHTML = '';
          baseSystems.forEach(b => {
              addMonthlyCheckRow({ base: b, checks: currentMonthlyCheckCols.map(() => ''), note: '' });
          });

          await saveMonthlyCheckData();
          filterMonthlyCheckTable();
          showToast('기본 시스템 목록이 불러와졌습니다.');
      }
  
	  // (8-1) 페이지 불러오기 모달 제어 (취약점 작성 페이지명 / 자료 취합 요청 건명)
      async function openMonthlyCheckPageImportModal() {
          if (currentMonthlyCheckPageName === 'ALL') return alert('개별 페이지를 선택한 후 사용해주세요.');

          const allTables = await getAllFromDB('tables');
          const existingCols = getMonthlyCheckColumnsFromDOM();

          const vulnPages = allTables
              .filter(t => t.id && t.id.startsWith('vuln_page_'))
              .sort((a, b) => a.pageName.localeCompare(b.pageName, undefined, { numeric: true, sensitivity: 'base' }));

          const gatherPages = allTables
              .filter(t => t.id && t.id.startsWith('data_gather_page_'))
              .sort((a, b) => a.pageName.localeCompare(b.pageName, undefined, { numeric: true, sensitivity: 'base' }));

          const renderCheckboxList = (containerId, pages) => {
              const box = document.getElementById(containerId);
              if (!box) return;
              if (pages.length === 0) {
                  box.innerHTML = '<div style="font-size:13px; color:var(--text-muted); padding:6px;">등록된 페이지가 없습니다.</div>';
                  return;
              }
              box.innerHTML = pages.map(p => {
                  const alreadyExists = existingCols.includes(p.pageName);
                  return `
                      <label style="display:flex; align-items:center; gap:8px; padding:6px 4px; cursor:${alreadyExists ? 'default' : 'pointer'}; font-size:14px; color:${alreadyExists ? 'var(--text-muted)' : 'var(--text-main)'};">
                          <input type="checkbox" class="mc-import-chk" value="${escapeHtmlText(p.pageName).replace(/"/g, '"')}" ${alreadyExists ? 'disabled' : ''} style="width:16px; height:16px; cursor:pointer;">
                          <span>${escapeHtmlText(p.pageName)}${alreadyExists ? ' (이미 추가됨)' : ''}</span>
                      </label>
                  `;
              }).join('');
          };

          renderCheckboxList('mc-import-vuln-list', vulnPages);
          renderCheckboxList('mc-import-gather-list', gatherPages);
          document.getElementById('monthly-check-page-import-modal').classList.add('active');
      }

      function closeMonthlyCheckPageImportModal() {
          document.getElementById('monthly-check-page-import-modal').classList.remove('active');
      }

      async function confirmImportMonthlyCheckPages() {
          const checkedBoxes = Array.from(document.querySelectorAll('#monthly-check-page-import-modal .mc-import-chk:checked'));
          if (checkedBoxes.length === 0) {
              alert('추가할 페이지를 하나 이상 선택해주세요.');
              return;
          }

          const cols = getMonthlyCheckColumnsFromDOM();
          const newCols = [];
          checkedBoxes.forEach(chk => {
              const name = chk.value.trim();
              if (name && !cols.includes(name)) {
                  cols.push(name);
                  newCols.push(name);
              }
          });

          if (newCols.length === 0) {
              closeMonthlyCheckPageImportModal();
              return;
          }

          const allTables = await getAllFromDB('tables');
          const linkedPageMap = new Map();
          allTables.forEach(t => {
              if (t && t.id && (t.id.startsWith('vuln_page_') || t.id.startsWith('data_gather_page_')) && t.pageName) {
                  linkedPageMap.set(t.pageName, t);
              }
          });

          renderMonthlyCheckHeader(cols);
          document.querySelectorAll('#monthly-check-tbody tr').forEach(tr => {
              const sysName = getPlainTextFromCell(tr.cells[1]);
              const detailName = getPlainTextFromCell(tr.cells[2]);

              newCols.forEach(colName => {
                  const pageObj = linkedPageMap.get(colName);
                  const initialStatus = isLinkedPageRowCompleted(pageObj, sysName, detailName) ? '작성완료' : '';
                  const td = createMonthlyCheckSelectTd(initialStatus);
                  tr.insertBefore(td, tr.cells[tr.cells.length - 2]);
              });
          });

          applyMonthlyCheckColumnVisibility();
          applyLockState();
          await saveMonthlyCheckData();
          filterMonthlyCheckTable();
          closeMonthlyCheckPageImportModal();
          setTimeout(syncTopScrollWidth, 100);
          showToast(`${newCols.length}개 페이지가 체크 항목으로 추가되었습니다.`);
      }  

      // (9) 행 추가 및 작성 현황 계산
      function addMonthlyCheckRow(rowData = null) {
          const tbody = document.getElementById('monthly-check-tbody');
          const nextNo = String(tbody.querySelectorAll('tr').length + 1);
          const base = (rowData && rowData.base) ? rowData.base : [nextNo, '', '', '', ''];
          const checks = (rowData && rowData.checks) ? rowData.checks : currentMonthlyCheckCols.map(() => '');
          const note = (rowData && rowData.note !== undefined) ? rowData.note : '';

          const tr = document.createElement('tr');
          for (let i = 0; i < 5; i++) {
              const td = document.createElement('td');
              td.className = 'editable-cell';
              td.contentEditable = 'true';
              td.setAttribute('spellcheck', 'false');
              if (i === 1) td.style.fontWeight = '600';
              if (i === 1 || i === 2) td.style.textAlign = 'left';
              td.innerHTML = escapeHtmlText(base[i] || (i === 0 ? nextNo : ''));
              tr.appendChild(td);
          }

          currentMonthlyCheckCols.forEach((_, idx) => {
              tr.appendChild(createMonthlyCheckSelectTd(checks[idx] || ''));
          });

          const noteTd = document.createElement('td');
          noteTd.className = 'editable-cell';
          noteTd.contentEditable = 'true';
          noteTd.setAttribute('spellcheck', 'false');
          noteTd.style.textAlign = 'left';
          noteTd.style.whiteSpace = 'pre-wrap';
          noteTd.innerHTML = escapeHtmlText(note);
          tr.appendChild(noteTd);

          const delTd = document.createElement('td');
          delTd.className = 'no-print btn-edit-only';
          delTd.style.textAlign = 'center';
          delTd.innerHTML = `<button class="btn btn-danger" style="height:28px; padding:0 8px; font-size:13px;" onclick="this.closest('tr').remove(); saveMonthlyCheckData(); filterMonthlyCheckTable();"><i class="fas fa-trash"></i></button>`;
          tr.appendChild(delTd);

		  tbody.appendChild(tr);
          applyMonthlyCheckColumnVisibility();
          applyLockState();
          updateMonthlyCheckProgress();
      }

      function getVisibleMonthlyCheckIndices() {
          const cols = getMonthlyCheckColumnsFromDOM();
          const indices = [];
          cols.forEach((colName, idx) => {
              if (!hiddenMonthlyCheckCols.has(colName)) indices.push(idx);
          });
          return indices;
      }

      function updateMonthlyCheckProgress() {
          const visibleIndices = getVisibleMonthlyCheckIndices();
          const rows = Array.from(document.querySelectorAll('#monthly-check-tbody tr'));
          let total = 0;
          let completed = 0;
          rows.forEach(tr => {
              const targetSelects = visibleIndices
                  .map(idx => tr.cells[5 + idx]?.querySelector('select.status-select'))
                  .filter(Boolean);
              if (targetSelects.length === 0) return;
              total++;
              if (targetSelects.every(sel => sel.value !== '' && sel.value !== '미작성')) {
                  completed++;
              }
          });
          const el = document.getElementById('monthly-check-progress');
          if (el) el.textContent = `${completed} / ${total}`;
      }

      // (10) 시스템/세부내역 필터 및 입력 완료 숨기기
      function updateMonthlyCheckFilterOptions() {
          const rows = document.getElementById('monthly-check-tbody').querySelectorAll('tr');
          const sysSet = new Set();
          rows.forEach(tr => {
              const sysName = stripHTML(tr.cells[1]?.innerHTML || '').trim();
              if (sysName) sysSet.add(sysName);
          });

          const filter = document.getElementById('monthly-check-system-filter');
          if (!filter) return;
          const currentVal = filter.value;
          filter.innerHTML = '<option value="ALL">전체 시스템 보기</option>';
          Array.from(sysSet).forEach(sys => {
              const op = document.createElement('option');
              op.value = sys;
              op.textContent = sys;
              filter.appendChild(op);
          });
          filter.value = sysSet.has(currentVal) ? currentVal : 'ALL';

          updateMonthlyCheckDetailFilterOptions();
      }

      function updateMonthlyCheckDetailFilterOptions() {
          const sysVal = document.getElementById('monthly-check-system-filter')?.value || 'ALL';
          const detailFilter = document.getElementById('monthly-check-detail-filter');
          if (!detailFilter) return;

          const currentDetail = detailFilter.value;
          const detailSet = new Set();
          document.getElementById('monthly-check-tbody').querySelectorAll('tr').forEach(tr => {
              const sysName = stripHTML(tr.cells[1]?.innerHTML || '').trim();
              const detailName = stripHTML(tr.cells[2]?.innerHTML || '').trim();
              if (sysVal !== 'ALL' && sysName !== sysVal) return;
              if (detailName) detailSet.add(detailName);
          });

          detailFilter.innerHTML = '<option value="ALL">전체 세부내역</option>';
          Array.from(detailSet).forEach(detail => {
              const op = document.createElement('option');
              op.value = detail;
              op.textContent = detail;
              detailFilter.appendChild(op);
          });
          detailFilter.value = detailSet.has(currentDetail) ? currentDetail : 'ALL';
      }

      function onMonthlyCheckSystemFilterChange() {
          updateMonthlyCheckDetailFilterOptions();
          filterMonthlyCheckTable();
      }

      function toggleMonthlyCompletedRows() {
          hideMonthlyCompletedRows = !hideMonthlyCompletedRows;
          const btn = document.getElementById('btn-toggle-monthly-completed');
          if (hideMonthlyCompletedRows) {
              btn.innerHTML = '<i class="fas fa-eye"></i> 입력 완료 보이기';
              btn.classList.remove('btn-secondary');
              btn.classList.add('btn-accent');
          } else {
              btn.innerHTML = '<i class="fas fa-eye-slash"></i> 입력 완료 숨기기';
              btn.classList.remove('btn-accent');
              btn.classList.add('btn-secondary');
          }
          filterMonthlyCheckTable();
      }

      function filterMonthlyCheckTable() {
          const sys = document.getElementById('monthly-check-system-filter')?.value || 'ALL';
          const detail = document.getElementById('monthly-check-detail-filter')?.value || 'ALL';
          const visibleIndices = getVisibleMonthlyCheckIndices();

          document.getElementById('monthly-check-tbody').querySelectorAll('tr').forEach(tr => {
              const sysText = stripHTML(tr.cells[1]?.innerHTML || '').trim();
              const detailText = stripHTML(tr.cells[2]?.innerHTML || '').trim();
              const showSys = (sys === 'ALL' || sysText === sys);
              const showDetail = (detail === 'ALL' || detailText === detail);

              let showCompleted = true;
              if (hideMonthlyCompletedRows) {
                  const targetSelects = visibleIndices
                      .map(idx => tr.cells[5 + idx]?.querySelector('select.status-select'))
                      .filter(Boolean);
                  const allDone = targetSelects.length > 0 && targetSelects.every(sel => sel.value !== '' && sel.value !== '미작성');
                  if (allDone) showCompleted = false;
              }
              tr.style.display = (showSys && showDetail && showCompleted) ? '' : 'none';
          });
      }

      // (10-1) 조회항목 표시/숨김 제어 모달
      function applyMonthlyCheckColumnVisibility() {
          const cols = getMonthlyCheckColumnsFromDOM();
          const theadRow = document.getElementById('monthly-check-thead')?.rows[0];
          const tbodyRows = document.querySelectorAll('#monthly-check-tbody tr');

          cols.forEach((colName, idx) => {
              const isHidden = hiddenMonthlyCheckCols.has(colName);
              const displayVal = isHidden ? 'none' : '';
              if (theadRow && theadRow.cells[5 + idx]) {
                  theadRow.cells[5 + idx].style.display = displayVal;
              }
              tbodyRows.forEach(tr => {
                  if (tr.cells[5 + idx]) {
                      tr.cells[5 + idx].style.display = displayVal;
                  }
              });
          });

          const btn = document.getElementById('btn-monthly-check-view-cols');
          if (btn) {
              const hiddenCount = cols.filter(c => hiddenMonthlyCheckCols.has(c)).length;
              if (hiddenCount > 0) {
                  btn.classList.remove('btn-secondary');
                  btn.classList.add('btn-accent');
                  btn.innerHTML = `<i class="fas fa-table"></i> 조회항목 (${cols.length - hiddenCount}/${cols.length})`;
              } else {
                  btn.classList.remove('btn-accent');
                  btn.classList.add('btn-secondary');
                  btn.innerHTML = '<i class="fas fa-table"></i> 조회항목';
              }
          }

          const tableEl = document.getElementById('monthly-check-table');
          if (tableEl && typeof recalcUniversalTableWidth === 'function') {
              recalcUniversalTableWidth(tableEl);
          }
          setTimeout(syncTopScrollWidth, 50);
      }

      function openMonthlyCheckViewColsModal() {
          const cols = getMonthlyCheckColumnsFromDOM();
          const box = document.getElementById('mc-view-cols-list');
          if (!box) return;

          box.innerHTML = cols.map((colName, idx) => {
              const checked = !hiddenMonthlyCheckCols.has(colName);
              return `
                  <label style="display:flex; align-items:center; gap:8px; padding:6px 4px; cursor:pointer; font-size:14px; color:var(--text-main);">
                      <input type="checkbox" class="mc-view-col-chk" value="${escapeHtmlText(colName).replace(/"/g, '"')}" ${checked ? 'checked' : ''} style="width:16px; height:16px; cursor:pointer;">
                      <span>${idx + 1}. ${escapeHtmlText(colName)}</span>
                  </label>
              `;
          }).join('');

          document.getElementById('monthly-check-view-cols-modal').classList.add('active');
      }

      function closeMonthlyCheckViewColsModal() {
          document.getElementById('monthly-check-view-cols-modal').classList.remove('active');
      }

      function toggleAllMonthlyCheckViewCols(checked) {
          document.querySelectorAll('#mc-view-cols-list .mc-view-col-chk').forEach(chk => {
              chk.checked = checked;
          });
      }

      function confirmMonthlyCheckViewCols() {
          const checkboxes = Array.from(document.querySelectorAll('#mc-view-cols-list .mc-view-col-chk'));
          const checkedCount = checkboxes.filter(chk => chk.checked).length;
          if (checkedCount === 0) {
              alert('최소 1개 이상의 조회항목을 선택해주세요.');
              return;
          }

          hiddenMonthlyCheckCols.clear();
          checkboxes.forEach(chk => {
              if (!chk.checked) hiddenMonthlyCheckCols.add(chk.value);
          });

          applyMonthlyCheckColumnVisibility();
          updateMonthlyCheckProgress();
          filterMonthlyCheckTable();
          closeMonthlyCheckViewColsModal();
      }

      function changeCheckColor(selectElement) {
          if (selectElement.value === '미작성') {
              selectElement.classList.add('unresolved');
          } else {
              selectElement.classList.remove('unresolved');
          }
          saveMonthlyCheckData();
          filterMonthlyCheckTable();
      }

      // (11) 초기화 / 엑셀 / 출력
      async function clearMonthlyCheckData() {
          if (currentMonthlyCheckPageName === 'ALL') return alert('개별 페이지를 선택한 후 초기화해주세요.');
          if (!confirm(`현재 [${currentMonthlyCheckPageName}] 페이지의 작성 여부 데이터를 초기화하시겠습니까?`)) return;

          const baseSystems = await getBaseSystemsForMonthlyCheck();
          renderMonthlyCheckHeader(['작성 여부']);
          const tbody = document.getElementById('monthly-check-tbody');
          tbody.innerHTML = '';
          baseSystems.forEach(b => {
              addMonthlyCheckRow({ base: b, checks: [''], note: '' });
          });

          await saveMonthlyCheckData();
          filterMonthlyCheckTable();
          showToast('월별 체크 사항 데이터가 기본 시스템 기준으로 초기화되었습니다.');
      }

      async function downloadMonthlyCheckTemplate() {
          const wb = new ExcelJS.Workbook();
          const ws = wb.addWorksheet('월별체크사항');
          const cols = getMonthlyCheckColumnsFromDOM();
          const headers = ['번호', '정보보호시스템', '세부내역', '협력사', '엔지니어', ...cols, '전달사항'];

          ws.columns = headers.map((h, idx) => ({
              width: idx === 0 ? 8 : (idx <= 2 ? 22 : (idx <= 4 ? 15 : 18))
          }));

          const headerRow = ws.addRow(headers);
          headerRow.eachCell((c) => {
              c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF70AD47' } };
              c.font = { color: { argb: 'FFFFFFFF' }, bold: true };
              c.alignment = { horizontal: 'center', vertical: 'middle' };
              c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
          });

          const baseSystems = await getBaseSystemsForMonthlyCheck();
          baseSystems.forEach(b => {
              ws.addRow([...b, ...cols.map(() => ''), '']);
          });

          const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = '월별체크사항_양식.xlsx';
          a.click();
      }

      document.getElementById('excel-upload-monthly-check').addEventListener('change', async function(e) {
          const file = e.target.files[0]; if (!file) return;
          if (currentMonthlyCheckPageName === 'ALL') {
              alert('개별 페이지를 선택한 후 엑셀을 업로드해주세요.');
              e.target.value = '';
              return;
          }
          const reader = new FileReader();
          reader.onload = async (event) => {
              const wb = new ExcelJS.Workbook();
              await wb.xlsx.load(event.target.result);
              const ws = wb.worksheets[0];

              const headerRow = ws.getRow(1);
              const headers = [];
              headerRow.eachCell({ includeEmpty: false }, (cell, colNum) => {
                  headers[colNum - 1] = getCellValue(cell);
              });

              const noteColIdx = headers.findIndex(h => h && (h.includes('전달사항') || h.includes('비고')));
              const lastCheckIdx = noteColIdx !== -1 ? noteColIdx : headers.length;
              const dynCols = headers.slice(5, lastCheckIdx).filter(Boolean);
              renderMonthlyCheckHeader(dynCols.length > 0 ? dynCols : ['작성 여부']);

              const tbody = document.getElementById('monthly-check-tbody');
              tbody.innerHTML = '';

              ws.eachRow((row, rNumber) => {
                  if (rNumber > 1) {
                      const base = [];
                      for (let i = 1; i <= 5; i++) base.push(getCellValue(row.getCell(i)) || '');
                      const checks = currentMonthlyCheckCols.map((_, idx) => getCellValue(row.getCell(6 + idx)) || '');
                      const note = noteColIdx !== -1 ? (getCellValue(row.getCell(noteColIdx + 1)) || '') : '';
                      if (base.join('').trim() !== '' || checks.join('').trim() !== '') {
                          addMonthlyCheckRow({ base, checks, note });
                      }
                  }
              });

              if (tbody.children.length === 0) addMonthlyCheckRow();
              await saveMonthlyCheckData();
              filterMonthlyCheckTable();
              showToast('월별 체크 사항 엑셀이 로드되었습니다.');
          };
          reader.readAsArrayBuffer(file);
          e.target.value = '';
      });

      async function exportMonthlyCheckExcel() {
          await saveMonthlyCheckData();
          const wb = new ExcelJS.Workbook();
          const ws = wb.addWorksheet('월별체크사항');
		  const cols = getMonthlyCheckColumnsFromDOM();
          const visibleIndices = getVisibleMonthlyCheckIndices();
          const visibleCols = visibleIndices.map(i => cols[i]);
          const headers = ['번호', '정보보호시스템', '세부내역', '협력사', '엔지니어', ...visibleCols, '전달사항'];

          ws.columns = headers.map((_, idx) => ({
              width: idx === 0 ? 8 : (idx <= 2 ? 22 : (idx <= 4 ? 15 : 18))
          }));

          const headerRow = ws.addRow(headers);
          headerRow.eachCell((c) => {
              c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF70AD47' } };
              c.font = { color: { argb: 'FFFFFFFF' }, bold: true };
              c.alignment = { horizontal: 'center', vertical: 'middle' };
              c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
          });

          document.getElementById('monthly-check-tbody').querySelectorAll('tr').forEach(tr => {
              if (tr.style.display === 'none') return;
              const tds = tr.querySelectorAll('td');
              const rData = [];
              for (let i = 0; i < 5; i++) rData.push(getPlainTextFromCell(tds[i]));
			  visibleIndices.forEach(i => {
                  const sel = tds[5 + i]?.querySelector('select');
                  rData.push(sel ? sel.value : getPlainTextFromCell(tds[5 + i]));
              });
              rData.push(getPlainTextFromCell(tds[5 + cols.length]));

              const row = ws.addRow(rData);
              row.eachCell((c, colNum) => {
                  c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
                  c.alignment = { vertical: 'middle', horizontal: (colNum === 2 || colNum === 3 || colNum === headers.length) ? 'left' : 'center', wrapText: true };
                  if (c.value === '미작성') {
                      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF97316' } };
                      c.font = { color: { argb: 'FFFFFFFF' }, bold: true };
                  }
              });
          });

          const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
          const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `월별체크사항_${currentMonthlyCheckPageName}_${dateStr}.xlsx`;
          a.click();
      }

      function printMonthlyCheck() {
          let printDiv = document.getElementById('monthly-check-print-container');
          if (!printDiv) {
              printDiv = document.createElement('div');
              printDiv.id = 'monthly-check-print-container';
              document.body.appendChild(printDiv);
          }
          printDiv.innerHTML = '';

		  const cols = getMonthlyCheckColumnsFromDOM();
          const visibleIndices = getVisibleMonthlyCheckIndices();
          const visibleCols = visibleIndices.map(i => cols[i]);
          const tbodyRows = document.getElementById('monthly-check-tbody').rows;        

          let html = `
          <div class="print-page" style="width: 100%; margin-bottom: 20px;">
              <div class="print-header" style="text-align:center; margin-bottom:15px;">
                  <h1 style="font-size:18pt; margin-bottom:5px;">월별 체크 사항 이력</h1>
                  <p style="font-size:10pt; color:#555;">[${currentMonthlyCheckPageName}] 정보보호시스템 별 월별 작성 여부 현황</p>
              </div>
              <table class="data-table" style="width: 100%; border-collapse: collapse; font-size: 9pt; border: 1px solid #000; table-layout: auto;">
                  <thead>
                      <tr>
                          <th style="border:1px solid #000; padding:6px; background:#f1f5f9; -webkit-print-color-adjust:exact;">번호</th>
                          <th style="border:1px solid #000; padding:6px; background:#f1f5f9; -webkit-print-color-adjust:exact;">정보보호시스템</th>
                          <th style="border:1px solid #000; padding:6px; background:#f1f5f9; -webkit-print-color-adjust:exact;">세부내역</th>
                          <th style="border:1px solid #000; padding:6px; background:#f1f5f9; -webkit-print-color-adjust:exact;">협력사</th>
                          <th style="border:1px solid #000; padding:6px; background:#f1f5f9; -webkit-print-color-adjust:exact;">엔지니어</th>
						  ${visibleCols.map(c => `<th style="border:1px solid #000; padding:6px; background:#fef08a; -webkit-print-color-adjust:exact;">${escapeHtmlText(c)}</th>`).join('')}                          
                          <th style="border:1px solid #000; padding:6px; background:#f1f5f9; -webkit-print-color-adjust:exact;">전달사항</th>
                      </tr>
                  </thead>
                  <tbody>
          `;

          Array.from(tbodyRows).forEach(tr => {
              if (tr.style.display === 'none') return;
              const tds = tr.querySelectorAll('td');
              html += `<tr>`;
              for (let i = 0; i < 5; i++) {
                  html += `<td style="border:1px solid #000; padding:6px; text-align:center;">${escapeHtmlText(getPlainTextFromCell(tds[i]))}</td>`;
              }
			  visibleIndices.forEach(i => {
                  const sel = tds[5 + i]?.querySelector('select');
                  const val = sel ? sel.value : getPlainTextFromCell(tds[5 + i]);
                  const bgStyle = val === '미작성'
                      ? 'background-color:#f97316 !important; color:#fff !important; font-weight:bold; -webkit-print-color-adjust:exact; print-color-adjust:exact;'
                      : '';
                  html += `<td style="border:1px solid #000; padding:6px; text-align:center; ${bgStyle}">${escapeHtmlText(val)}</td>`;
              });
              html += `<td style="border:1px solid #000; padding:6px; text-align:left;">${escapeHtmlText(getPlainTextFromCell(tds[5 + cols.length]))}</td>`;
              html += `</tr>`;
          });

          html += `</tbody></table></div>`;
          printDiv.innerHTML = html;

          document.body.classList.add('printing-monthly-check');
          window.print();
          setTimeout(() => { document.body.classList.remove('printing-monthly-check'); }, 100);
      }
      // ==========================================
      // === 월별 체크 사항 전용 스크립트 기능 끝 ===
      // ==========================================