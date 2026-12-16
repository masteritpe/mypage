// ==========================================
// === CCE 페이지 초기화 (포맷 확정 시 확장 예정) ===
// ==========================================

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
        });
    });

    await initDB();
    applyLockState();
}
