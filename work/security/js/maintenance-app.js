// ==========================================
// === 유지보수 페이지 초기화 및 이벤트 연결 ===
// ==========================================

registerSaveHandler(saveContactData);
registerSaveHandler(saveRequestData);
registerSaveHandler(saveSsrData);
registerSaveHandler(saveCurrentScheduleToDB);
registerSaveHandler(saveMonthlyData);
registerSaveHandler(saveMonthlyCheckData);
registerSaveHandler(saveMailFormatData);
registerSaveHandler(saveDataGatherData);

document.addEventListener('input', (e) => {
    if (e.target.closest('#contact-partner-tbody') || e.target.closest('#contact-manager-tbody')) saveContactData();
    if (e.target.closest('#request-tbody')) saveRequestData();
    if (e.target.closest('#ssr-tbody')) saveSsrData();
    if (e.target.closest('#schedule-tbody')) {
        saveCurrentScheduleToDB();
        const tr = e.target.closest('tr');
        if (tr) applyPassStyle(tr);
    }
    if (e.target.closest('#monthly-tbody')) saveMonthlyData();
    if (e.target.closest('#monthly-check-tbody')) saveMonthlyCheckData();
    if (e.target.closest('#mail-format-tbody')) { saveMailFormatData(); updateMailFormatCategoryFilter(); }
    if (e.target.closest('#data-gather-table')) { saveDataGatherData(); updateDataGatherProgress(); }
});

async function loadMaintenanceDataFromDB() {
    // 1. 연락처
    const cp_res = await getFromDB('tables', 'contact_partner');
    document.getElementById('contact-partner-tbody').innerHTML = '';
    if (cp_res && cp_res.data.length > 0) {
        cp_res.data.forEach(d => addContactPartnerRow([d.c1, d.c2, d.c3, d.c4, d.c5, d.c6, d.c7, d.c8, d.c9, d.c10, d.c11 || '']));
    } else {
        addContactPartnerRow(['1', '웹 방화벽', 'A시큐리티', 'Rocky 8.10', '홍길동', '010-1111-2222', 'hong@a.com', '이방어', '010-3333-4444', 'lee@a.com', '']);
    }

    const cm_res = await getFromDB('tables', 'contact_manager');
    document.getElementById('contact-manager-tbody').innerHTML = '';
    if (cm_res) {
        if (cm_res.meta) {
            document.getElementById('th-manager-a').innerText = cm_res.meta.aName || 'A사';
            document.getElementById('th-manager-b').innerText = cm_res.meta.bName || 'B사';
        }
        if (cm_res.data.length > 0) cm_res.data.forEach(d => addContactManagerRow([d.c1, d.c2, d.c3, d.c4, d.c5, d.c6, d.c7]));
        else addContactManagerRow(['1', 'DB서버', '암호화 솔루션', 'B보안', '김운영', '최인프라', '박솔루션']);
    } else {
        addContactManagerRow(['1', 'DB서버', '암호화 솔루션', 'B보안', '김운영', '최인프라', '박솔루션']);
    }

    const allTables = await getAllFromDB('tables');

    // 2. ShellCop 이슈 현황관리
    const r_res = await getFromDB('tables', 'request');
    document.getElementById('request-tbody').innerHTML = '';
    if (r_res && r_res.data.length > 0) {
        r_res.data.forEach(d => {
            if (d.col1 !== undefined) {
                addRequestRow({ no: '1', date: d.col5, requester: d.col3, category: '기타', issue: d.col2, desiredDate: '-', review: '-', targetDate: '-', details: '-', status: '검토중', solutionImp: '-', confirmer: d.col4 });
            } else {
                addRequestRow(d);
            }
        });
    } else {
        addRequestRow({ no: '1', date: '2025.02', requester: 'A시스템팀', category: '개선 사항', issue: '에이전트 로그 탐지 자동 예외기능 추가', desiredDate: '-', review: '2025.02.28', targetDate: '-', details: '- 내부검토 진행 중', status: '검토중', solutionImp: '-', confirmer: '' });
    }
    updateRequestStats();

    // 3. SSR 이슈관리
    const ssr_res = await getFromDB('tables', 'ssr_request');
    document.getElementById('ssr-tbody').innerHTML = '';
    if (ssr_res && ssr_res.data.length > 0) {
        ssr_res.data.forEach(d => addSsrRow(d));
    } else {
        addSsrRow({ no: '1', date: '260210_4', status: '연구소 확인중', title: '샘플 안건 내역', details: '상세 내역 기입', note: '', manager: '보안팀', progress: '담당자 확인 진행 중', plan: '패치 적용 예정', result: '-' });
    }
    updateSsrStats();

    // 4. 월별 관리 사항
    let monthlyPages = allTables.filter(t => t.id && t.id.startsWith('monthly_page_'));
    const oldMonthly = await getFromDB('tables', 'monthly_manage');
    if (monthlyPages.length === 0 && oldMonthly) {
        oldMonthly.id = 'monthly_page_기본월';
        oldMonthly.pageName = '기본월';
        await saveToDB('tables', oldMonthly);
        monthlyPages = [oldMonthly];
        const tx = db.transaction('tables', 'readwrite');
        tx.objectStore('tables').delete('monthly_manage');
    }
    if (monthlyPages.length === 0) {
        const defaultPage = { id: 'monthly_page_기본월', pageName: '기본월', data: [] };
        await saveToDB('tables', defaultPage);
        monthlyPages.push(defaultPage);
    }
    await refreshMonthlyPageSelector();
    const mSel = document.getElementById('monthly-page-selector');
    await loadMonthlyPageFromDB(mSel.options.length > 1 ? mSel.options[1].value : mSel.options[0].value);

    // 5. 자료 취합
    await initDataGatherPagesFromDB();

    // 6. 월별 체크 사항
    let monthlyCheckPages = allTables.filter(t => t.id && t.id.startsWith('monthly_check_page_'));
    const oldMonthlyCheck = await getFromDB('tables', 'monthly_check');
    if (monthlyCheckPages.length === 0 && oldMonthlyCheck) {
        oldMonthlyCheck.id = 'monthly_check_page_기본월';
        oldMonthlyCheck.pageName = '기본월';
        await saveToDB('tables', oldMonthlyCheck);
        monthlyCheckPages = [oldMonthlyCheck];
        const tx = db.transaction('tables', 'readwrite');
        tx.objectStore('tables').delete('monthly_check');
    }
    if (monthlyCheckPages.length === 0) {
        const defaultPage = { id: 'monthly_check_page_기본월', pageName: '기본월', cols: ['작성 여부'], rows: [] };
        await saveToDB('tables', defaultPage);
        monthlyCheckPages.push(defaultPage);
    }
    await refreshMonthlyCheckPageSelector();
    const mcSel = document.getElementById('monthly-check-page-selector');
    await loadMonthlyCheckPageFromDB(mcSel.options.length > 1 ? mcSel.options[1].value : mcSel.options[0].value);

    // 7. 메일 포맷
    const mf_res = await getFromDB('tables', 'mail_format');
    document.getElementById('mail-format-tbody').innerHTML = '';
    if (mf_res && mf_res.data && mf_res.data.length > 0) {
        mf_res.data.forEach(d => addMailFormatRow(d));
    } else {
        addMailFormatRow({
            no: '1',
            category: '취약점 점검 요청',
            name: '월간 취약점 점검 요청 메일',
            recipients: '협력사 엔지니어(정/부), 시스템 담당자',
            subject: '[보안유지보수] 2026년 OO월 정보보호시스템 취약점 점검 요청의 건',
            body: '안녕하세요, 보안운영팀입니다.\n\n금월 신규 발표된 보안 취약점(CVE)에 대한 영향도 확인 및 점검을 요청드립니다.\n\n1. 점검 대상 : 담당 정보보호시스템\n2. 점검 항목 : 첨부된 취약점 점검표(CVE 리스트) 참조\n3. 회신 기한 : 2026년 OO월 OO일(요일) 17:00까지\n4. 회신 내용 : 취약점별 상태(해당없음/조치완료/미조치 등) 및 조치(예정)일 기입\n\n기한 내 회신 부탁드립니다.\n감사합니다.',
            note: '점검표 엑셀 첨부'
        });
        addMailFormatRow({
            no: '2',
            category: '자료 요청',
            name: '정기점검 산출물 자료 요청 메일',
            recipients: '협력사 엔지니어(정/부)',
            subject: '[보안유지보수] 2026년 OO월 정기점검 보고서 및 증적 자료 요청',
            body: '안녕하세요, 보안운영팀입니다.\n\nOO월 정기점검 완료에 따른 산출물 제출을 요청드립니다.\n\n1. 요청 자료 : 정기점검 보고서, 시스템 점검 체크리스트, 패치/변경 증적\n2. 제출 기한 : 2026년 OO월 OO일(요일)까지\n3. 비고 : 특이사항 및 EOS/업그레이드 일정이 있는 경우 함께 기재 요청\n\n확인 후 회신 부탁드립니다.\n감사합니다.',
            note: '매월 말일 기준 요청'
        });
        addMailFormatRow({
            no: '3',
            category: '패치 작업 안내',
            name: '보안 패치 작업 일정 사전 안내',
            recipients: '시스템 담당자, 관련 부서 담당자',
            subject: '[보안유지보수] 정보보호시스템 보안 패치 작업 일정 안내',
            body: '안녕하세요, 보안운영팀입니다.\n\n아래와 같이 정보보호시스템 보안 패치 작업을 진행할 예정이오니 업무에 참고 부탁드립니다.\n\n1. 대상 시스템 : OO 시스템\n2. 작업 일시 : 2026년 OO월 OO일(요일) OO:00 ~ OO:00\n3. 작업 내용 : 취약점(CVE-XXXX-XXXX) 조치 및 버전 패치\n4. 서비스 영향 : 작업 시간 중 일시적 순단 발생 가능\n\n관련 문의사항은 보안운영팀으로 연락 부탁드립니다.\n감사합니다.',
            note: '작업 3일 전 발송'
        });
    }
    updateMailFormatCategoryFilter();
    filterMailFormatTable();

    // 8. 일정관리
    const s_all = await getAllFromDB('schedules');
    s_all.sort((a, b) => a.sheetName.localeCompare(b.sheetName, undefined, { numeric: true, sensitivity: 'base' }));
    const selector = document.getElementById('schedule-sheet-selector');
    if (s_all.length > 0) {
        selector.innerHTML = '';
        s_all.forEach(s => {
            const option = document.createElement('option');
            option.value = s.sheetName;
            option.textContent = s.sheetName;
            selector.appendChild(option);
        });
        await loadScheduleSheetFromDB(s_all[0].sheetName);
    } else {
        currentEditingSheetName = '기본일정';
        selector.innerHTML = `<option value="기본일정">기본일정</option>`;
        document.getElementById('schedule-tbody').innerHTML = '';
        addScheduleRow();
    }

    applyLockState();
}

async function initializeAppLogic() {
    const navItems = document.querySelectorAll('.nav-item');
    const tabPanes = document.querySelectorAll('.tab-pane');
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            navItems.forEach(nav => nav.classList.remove('active'));
            tabPanes.forEach(pane => pane.classList.remove('active'));
            const targetId = item.getAttribute('data-target');
            item.classList.add('active');
            document.getElementById(targetId).classList.add('active');
            updatePageTabTitle(targetId);
            setTimeout(syncTopScrollWidth, 50);
        });
    });

    const subTabs = document.querySelectorAll('.sub-tab');
    const subContents = document.querySelectorAll('.sub-tab-content');
    subTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            subTabs.forEach(t => t.classList.remove('active'));
            subContents.forEach(c => c.classList.remove('active'));
            tab.classList.add('active');
            document.getElementById(tab.getAttribute('data-sub')).classList.add('active');
        });
    });

    bindTopScrollSync('monthly-top-scroll', 'monthly-table-wrapper', 'monthly-table');
    bindTopScrollSync('monthly-check-top-scroll', 'monthly-check-table-wrapper', 'monthly-check-table');
    bindTopScrollSync('data-gather-top-scroll', 'data-gather-table-wrapper', 'data-gather-table');

    await initDB();
    await loadMaintenanceDataFromDB();

    document.getElementById('schedule-tbody').addEventListener('input', updateScheduleSummary);
    document.getElementById('schedule-tbody').addEventListener('change', updateScheduleSummary);
    applyLockState();
}
