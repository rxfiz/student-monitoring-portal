/* -*- coding: utf-8 -*- */
/* admin.js (Redesigned for Teacher Dashboard features) */

document.addEventListener('DOMContentLoaded', async () => {
    let currentUser = null;
    try {
        const response = await fetch('/api/staff/current');
        if (!response.ok) {
            window.location.href = '/login.html';
            return;
        }
        currentUser = await response.json();
        window.currentUser = currentUser;
    } catch (e) {
        console.error('Помилка завантаження профілю:', e);
        window.location.href = '/login.html';
        return;
    }

    document.getElementById('staff-name').textContent = currentUser.full_name;
    const roleBadge = document.getElementById('staff-role-badge');
    
    roleBadge.className = 'profile-role'; 
    if (currentUser.role === 'admin') {
        roleBadge.textContent = 'Super Admin';
        roleBadge.classList.add('admin');
    } else if (currentUser.role === 'manager') {
        roleBadge.textContent = 'Manager';
        roleBadge.classList.add('manager');
    } else {
        roleBadge.textContent = 'Teacher';
        roleBadge.classList.add('teacher');
    }

    buildTopNav(currentUser.role);
    loadDashboard(currentUser.role);

    // Create profile dropdown dynamically
    const profileTrigger = document.getElementById('profile-trigger');
    const roleName = roleBadge.textContent;
    
    if (profileTrigger) {
        const dropdown = document.createElement("div");
        dropdown.className = "profile-dropdown";
        dropdown.id = "profile-dropdown";
        dropdown.innerHTML = `
            <div class="dropdown-header">
                <div class="dropdown-student-name" title="${currentUser.full_name}">${currentUser.full_name}</div>
                <div class="dropdown-student-group">Рівень доступу: ${roleName}</div>
            </div>
            <div class="dropdown-menu">
                <a href="#" class="dropdown-item" id="btn-profile-info">
                    <svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>
                    <span>Мій профіль</span>
                </a>
                <a href="#" class="dropdown-item logout" id="btn-logout-dropdown">
                    <svg viewBox="0 0 24 24"><path d="M13 3h-2v10h2V3zm4.83 2.17l-1.42 1.42C17.99 7.86 19 9.81 19 12c0 3.87-3.13 7-7 7s-7-3.13-7-7c0-2.19 1.01-4.14 2.58-5.42L6.17 5.17C4.23 6.82 3 9.26 3 12c0 4.97 4.03 9 9 9s9-4.03 9-9c0-2.74-1.23-5.18-3.17-6.83z"/></svg>
                    <span>Вийти</span>
                </a>
            </div>
        `;
        profileTrigger.appendChild(dropdown);

        // Click on profile toggles dropdown
        profileTrigger.addEventListener("click", (e) => {
            if (e.target.closest('a')) return; // let links work
            dropdown.classList.toggle("show");
        });

        // Close when clicking outside
        document.addEventListener("click", (e) => {
            if (!profileTrigger.contains(e.target)) {
                dropdown.classList.remove("show");
            }
        });

        // "Мій профіль" action
        document.getElementById('btn-profile-info').addEventListener('click', (e) => {
            e.preventDefault();
            showAdminProfileModal(currentUser, roleName);
            dropdown.classList.remove("show");
        });

        // Logout action
        document.getElementById('btn-logout-dropdown').addEventListener('click', async (e) => {
            e.preventDefault();
            try {
                await fetch('/api/auth/logout', { method: 'POST' });
                window.location.href = '/login.html';
            } catch (error) {
                console.error('Logout error:', error);
            }
        });
    }
});

/**
 * Генерує верхнє навігаційне меню (як у студентів)
 */
function buildTopNav(role) {
    const navContainer = document.getElementById('top-nav');
    
    let menuHTML = `
        <a href="#" class="nav-item active" onclick="navClick(this, () => loadDashboard('${role}'))">Головна</a>
        <a href="#" class="nav-item" onclick="navClick(this, () => loadGradesManager())">Оцінювання</a>
        <a href="#" class="nav-item" onclick="navClick(this, () => loadHomeworkManager())">Домашні завдання</a>
        <a href="#" class="nav-item" onclick="navClick(this, () => loadAttendanceManager())">Відвідуваність</a>
        <a href="#" class="nav-item" id="nav-absence" onclick="navClick(this, () => loadAbsenceRequests())">Заявки <span id="absence-badge" class="absence-nav-badge" style="display:none"></span></a>
    `;

    if (role === 'manager' || role === 'admin') {
        menuHTML += `
            <a href="#" class="nav-item" onclick="navClick(this, () => loadScheduleManager())">Розклад</a>
            <a href="#" class="nav-item" onclick="navClick(this, () => loadUsersManagement())">Акаунти</a>
            <a href="#" class="nav-item" onclick="navClick(this, () => loadNewsManager())">Новини</a>
        `;
    }

    if (role === 'admin') {
        menuHTML += `
            <a href="#" class="nav-item" onclick="navClick(this, () => loadGlobalSettings())">Налаштування</a>
        `;
    }

    navContainer.innerHTML = menuHTML;
    // Підвантажуємо кількість нових заявок для бейджу
    loadAbsenceBadge();
}

function navClick(el, callback) {
    document.querySelectorAll('.nav-item').forEach(l => l.classList.remove('active'));
    el.classList.add('active');
    callback();
}

/**
 * Завантажує головний Dashboard з метриками
 */
async function loadDashboard(role) {
    document.getElementById('page-title').textContent = 'Головна панель';
    const mainContent = document.getElementById('admin-content');
    
    if (role === 'teacher') {
        try {
            mainContent.innerHTML = '<div class="loading-spinner-container"><div class="spinner"></div><p>Завантаження аналітики...</p></div>';
            
            const statsRes = await fetch('/api/teacher/dashboard_stats');
            const statsData = await statsRes.json();
            
            let subjectsCards = '';
            if (statsData.subjects.length > 0) {
                subjectsCards = statsData.subjects.map(s => `
                    <div class="stat-card">
                        <div class="stat-icon blue">
                            <svg viewBox="0 0 24 24"><path d="M12 3L1 9l4 2.18v6L12 21l7-3.82v-6l2.12-1.15L24 9L12 3zm6.82 6L12 12.72 5.18 9 12 5.28 18.82 9zM17 15.99l-5 2.73-5-2.73v-3.72l5 2.73 5-2.73v3.72z"/></svg>
                        </div>
                        <div class="stat-info">
                            <h4>Предмет</h4>
                            <div class="stat-value" style="font-size: 1.2rem; margin-top:5px;">${s.subject_name}</div>
                        </div>
                    </div>
                `).join('');
            } else {
                subjectsCards = '<p style="color:var(--clr-grey);">Ви поки не маєте закріплених предметів.</p>';
            }

            mainContent.innerHTML = `
                <div class="admin-controls">
                    <div class="admin-card" style="flex: 2; min-width: 300px;">
                        <div class="admin-card-header">
                            <h3>Графік успішності класів</h3>
                        </div>
                        <div style="position: relative; height:300px; width:100%">
                            <canvas id="performanceChart"></canvas>
                        </div>
                    </div>
                    <div class="admin-card" style="flex: 1; min-width: 250px;">
                        <div class="admin-card-header">
                            <h3>Загалом пропусків</h3>
                        </div>
                        <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; height: 100%;">
                            <h1 style="font-size: 4rem; color: #e53e3e; margin:0;">${statsData.total_absences_all}</h1>
                            <p style="color: var(--clr-grey); margin-top:10px;">пропущених занять студентами</p>
                            <button class="btn-primary" style="margin-top:20px;" onclick="document.querySelectorAll('.nav-item')[2].click()">Відмітити присутність</button>
                        </div>
                    </div>
                </div>

                <div class="admin-card">
                    <div class="admin-card-header">
                        <h3>Дисципліни під вашим керівництвом</h3>
                        <button class="btn-primary" style="padding: 6px 12px; font-size: 0.85rem;" onclick="document.querySelectorAll('.nav-item')[1].click()">Виставити оцінки</button>
                    </div>
                    <div class="stats-grid">
                        ${subjectsCards}
                    </div>
                </div>
            `;

            // Draw Chart.js
            if (statsData.subjects.length > 0) {
                const ctx = document.getElementById('performanceChart').getContext('2d');
                new Chart(ctx, {
                    type: 'bar',
                    data: {
                        labels: statsData.subjects.map(s => s.subject_name),
                        datasets: [{
                            label: 'Середній бал',
                            data: statsData.subjects.map(s => s.avg_grade),
                            backgroundColor: 'rgba(12, 131, 196, 0.6)',
                            borderColor: 'rgba(12, 131, 196, 1)',
                            borderWidth: 1,
                            borderRadius: 4
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        scales: {
                            y: {
                                beginAtZero: true,
                                max: 5
                            }
                        }
                    }
                });
            }

        } catch(e) {
             mainContent.innerHTML = `<p style="color:red">Помилка завантаження аналітики: ${e.message}</p>`;
        }
    } else {
        try {
            mainContent.innerHTML = '<div class="loading-spinner-container"><div class="spinner"></div><p>Завантаження статистики...</p></div>';
            const statsRes = await fetch('/api/admin/stats');
            const stats = await statsRes.json();
            
            mainContent.innerHTML = `
                <div class="stats-grid">
                    <div class="stat-card">
                        <div class="stat-icon blue">
                            <svg viewBox="0 0 24 24"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>
                        </div>
                        <div class="stat-info">
                            <h4>Всього студентів</h4>
                            <div class="stat-value">${stats.students || 0}</div>
                        </div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon green">
                            <svg viewBox="0 0 24 24"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>
                        </div>
                        <div class="stat-info">
                            <h4>Викладачів у системі</h4>
                            <div class="stat-value">${stats.teachers || 0}</div>
                        </div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon orange">
                            <svg viewBox="0 0 24 24"><path d="M4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm16-4H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H8V4h12v12z"/></svg>
                        </div>
                        <div class="stat-info">
                            <h4>Навчальні предмети</h4>
                            <div class="stat-value">${stats.subjects || 0}</div>
                        </div>
                    </div>
                </div>
            `;
        } catch(e) {
            mainContent.innerHTML = `<p style="color:red">Помилка завантаження статистики: ${e.message}</p>`;
        }
    }
}

/**
 * Інтерфейс виставлення оцінок (Teacher)
 */
let allSubjects = [];
let groupedStudents = {};

async function loadGradesManager() {
    document.getElementById('page-title').textContent = 'Виставлення оцінок';
    const mainContent = document.getElementById('admin-content');
    mainContent.innerHTML = '<div class="loading-spinner-container"><div class="spinner"></div><p>Завантаження даних...</p></div>';

    try {
        const [subRes, stRes] = await Promise.all([
            fetch('/api/teacher/subjects'),
            fetch('/api/teacher/students')
        ]);
        allSubjects = await subRes.json();
        groupedStudents = await stRes.json();

        let html = `
            <div class="admin-card">
                <div class="admin-card-header">
                    <h3>Крок 1: Параметри уроку</h3>
                </div>
                <div class="admin-controls">
                    <select id="subject-select" class="admin-select">
                        <option value="" disabled selected>Оберіть предмет...</option>
                        ${allSubjects.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}
                    </select>
                    <select id="group-select" class="admin-select">
                        <option value="" disabled selected>Оберіть групу...</option>
                        ${Object.keys(groupedStudents).map(g => `<option value="${g}">${g}</option>`).join('')}
                    </select>
                </div>
                <div class="admin-controls" style="margin-top: 15px;">
                    <input type="date" id="lesson-date" class="admin-input" value="${new Date().toISOString().split('T')[0]}" required>
                </div>
            </div>
            
            <div class="admin-card" id="students-container" style="display:none;">
                <div class="admin-card-header">
                    <h3>Крок 2: Виставлення оцінок</h3>
                    <button class="btn-primary" onclick="submitAllGrades()" id="btn-submit-grades" style="background-color: #38a169;">Зберегти всі оцінки</button>
                </div>
                <p style="margin-bottom: 20px; color: var(--clr-grey); font-size: 0.9rem;">
                    Поставте оцінки (від 1 до 5) потрібним студентам. Порожні клітинки будуть проігноровані.
                </p>
                <div class="admin-table-wrapper">
                    <table class="admin-table">
                        <thead>
                            <tr>
                                <th style="width: 50px;">№</th>
                                <th>ПІБ Студента</th>
                                <th style="width: 150px;">Оцінка</th>
                            </tr>
                        </thead>
                        <tbody id="students-tbody"></tbody>
                    </table>
                </div>
            </div>
        `;
        mainContent.innerHTML = html;

        document.getElementById('subject-select').addEventListener('change', () => { checkFilters(); });
        document.getElementById('group-select').addEventListener('change', () => { checkFilters(); });

    } catch (e) {
        mainContent.innerHTML = `<p style="color:red">Помилка: ${e.message}</p>`;
    }
}



function checkFilters() {
    const subjId = document.getElementById('subject-select').value;
    const groupName = document.getElementById('group-select').value;
    const container = document.getElementById('students-container');
    const tbody = document.getElementById('students-tbody');
    
    if (subjId && groupName) {
        const students = groupedStudents[groupName] || [];
        tbody.innerHTML = students.map((st, i) => `
            <tr>
                <td>${st.journal_number}</td>
                <td class="student-name-cell">${st.full_name}</td>
                <td>
                    <input type="number" class="admin-input grade-bulk-input" data-student-id="${st.id}" min="1" max="5" placeholder="-" style="width:80px; text-align:center;">
                </td>
            </tr>
        `).join('');
        container.style.display = 'block';
    } else {
        container.style.display = 'none';
    }
}

window.submitAllGrades = async function() {
    const subjId = document.getElementById('subject-select').value;
    const lessonDate = document.getElementById('lesson-date').value;
    

    if (!subjId || !lessonDate) {
        showToast('Оберіть предмет та переконайтеся, що вказана дата!', 'error');
        return;
    }

    const inputs = document.querySelectorAll('.grade-bulk-input');
    const promises = [];
    let gradesToSubmit = 0;

    inputs.forEach(input => {
        const val = input.value;
        if (val && parseInt(val) >= 1 && parseInt(val) <= 5) {
            gradesToSubmit++;
            const payload = {
                student_id: parseInt(input.getAttribute('data-student-id')),
                subject_id: parseInt(subjId),
                grade: parseInt(val),
                date: lessonDate
            };
            promises.push(
                fetch('/api/teacher/grades', {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify(payload)
                })
            );
        }
    });

    if (gradesToSubmit === 0) {
        showToast('Ви не поставили жодної оцінки.', 'error');
        return;
    }

    const btn = document.getElementById('btn-submit-grades');
    const originalText = btn.textContent;
    btn.textContent = 'Збереження...';
    btn.disabled = true;

    try {
        const results = await Promise.all(promises);
        const allOk = results.every(res => res.ok);
        if (allOk) {
            showToast(`Збережено оцінок: ${gradesToSubmit}`, 'success');
            inputs.forEach(input => input.value = '');
        } else {
            showToast('Частину оцінок не вдалося зберегти. Перевірте з\'єднання.', 'error');
        }
    } catch(e) {
        showToast('Помилка мережі при збереженні.', 'error');
    } finally {
        btn.textContent = originalText;
        btn.disabled = false;
    }
};


/**
 * Інтерфейс управління відвідуваністю (Teacher)
 */
async function loadAttendanceManager() {
    document.getElementById('page-title').textContent = 'Журнал відвідуваності';
    const mainContent = document.getElementById('admin-content');
    mainContent.innerHTML = '<div class="loading-spinner-container"><div class="spinner"></div><p>Завантаження даних...</p></div>';

    try {
        if (!allSubjects.length) {
            const [subRes, stRes] = await Promise.all([
                fetch('/api/teacher/subjects'),
                fetch('/api/teacher/students')
            ]);
            allSubjects = await subRes.json();
            groupedStudents = await stRes.json();
        }

        let html = `
            <div class="admin-card">
                <div class="admin-card-header">
                    <h3>Оберіть параметри</h3>
                </div>
                <div class="admin-controls">
                    <select id="att-subject-select" class="admin-select">
                        <option value="" disabled selected>Оберіть предмет...</option>
                        ${allSubjects.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}
                    </select>
                    <select id="att-group-select" class="admin-select">
                        <option value="" disabled selected>Оберіть групу...</option>
                        ${Object.keys(groupedStudents).map(g => `<option value="${g}">${g}</option>`).join('')}
                    </select>
                    <input type="date" id="att-date" class="admin-input" value="${new Date().toISOString().split('T')[0]}">
                </div>
            </div>
            
            <div class="admin-card" id="att-students-container" style="display:none;">
                <div class="admin-card-header">
                    <h3>Відмітка відсутніх</h3>
                </div>
                <p style="margin-bottom: 20px; color: var(--clr-grey); font-size: 0.9rem;">
                    Позначте лише відсутніх студентів на обрану дату.
                </p>
                <div class="admin-table-wrapper">
                    <table class="admin-table">
                        <thead>
                            <tr>
                                <th style="width: 50px;">№</th>
                                <th>ПІБ Студента</th>
                                <th style="width: 250px;">Дія (Відмітити пропуск)</th>
                            </tr>
                        </thead>
                        <tbody id="att-students-tbody"></tbody>
                    </table>
                </div>
            </div>
        `;
        mainContent.innerHTML = html;

        const checkAttFilters = () => {
            const subjId = document.getElementById('att-subject-select').value;
            const groupName = document.getElementById('att-group-select').value;
            const dateVal = document.getElementById('att-date').value;
            const container = document.getElementById('att-students-container');
            const tbody = document.getElementById('att-students-tbody');
            
            if (subjId && groupName && dateVal) {
                const students = groupedStudents[groupName] || [];
                tbody.innerHTML = students.map((st) => `
                    <tr>
                        <td>${st.journal_number}</td>
                        <td class="student-name-cell">${st.full_name}</td>
                        <td>
                            <div style="display:flex; gap: 8px;">
                                <button class="btn-secondary" style="padding: 4px 10px; font-size: 0.8rem; border-color: #e53e3e; color: #e53e3e;" 
                                        onclick="submitAttendance(this, ${st.id}, ${subjId}, 'н')">
                                    "Н" (Без причини)
                                </button>
                                <button class="btn-secondary" style="padding: 4px 10px; font-size: 0.8rem; border-color: #d69e2e; color: #d69e2e;" 
                                        onclick="submitAttendance(this, ${st.id}, ${subjId}, 'п')">
                                    "П" (Поважна)
                                </button>
                            </div>
                        </td>
                    </tr>
                `).join('');
                container.style.display = 'block';
            } else {
                container.style.display = 'none';
            }
        };

        document.getElementById('att-subject-select').addEventListener('change', checkAttFilters);
        document.getElementById('att-group-select').addEventListener('change', checkAttFilters);
        document.getElementById('att-date').addEventListener('change', checkAttFilters);

    } catch (e) {
        mainContent.innerHTML = `<p style="color:red">Помилка: ${e.message}</p>`;
    }
}

window.submitAttendance = async function(btn, studentId, subjectId, statusMark) {
    const dateVal = document.getElementById('att-date').value;
    const originalText = btn.textContent;
    btn.textContent = '...';
    btn.disabled = true;

    try {
        const res = await fetch('/api/teacher/attendance', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
                student_id: studentId,
                subject_id: subjectId,
                date: dateVal,
                status: statusMark
            })
        });
        if (res.ok) {
            btn.textContent = 'Збережено!';
            btn.style.backgroundColor = '#c6f6d5';
            btn.style.color = '#22543d';
        } else {
            const data = await res.json();
            alert('Помилка: ' + data.detail);
            btn.textContent = originalText;
            btn.disabled = false;
        }
    } catch(err) {
        alert('Помилка мережі');
        btn.textContent = originalText;
        btn.disabled = false;
    }
};

/**
 * Інтерфейс управління домашніми завданнями (Стрічка ДЗ)
 */
async function loadHomeworkManager() {
    document.getElementById('page-title').textContent = 'Стрічка домашніх завдань';
    const mainContent = document.getElementById('admin-content');
    mainContent.innerHTML = '<div class="loading-spinner-container"><div class="spinner"></div><p>Завантаження даних...</p></div>';

    try {
        if (!allSubjects.length) {
            const subRes = await fetch('/api/teacher/subjects');
            allSubjects = await subRes.json();
        }
        if (!Object.keys(groupedStudents).length) {
            const stRes = await fetch('/api/teacher/students');
            groupedStudents = await stRes.json();
        }

        let html = `
            <div class="admin-card">
                <div class="admin-card-header">
                    <h3>Фільтр стрічки</h3>
                </div>
                <div class="admin-controls">
                    <div class="form-group" style="flex: 1; min-width: 200px;">
                        <label>Предмет</label>
                        <select id="hw-subject-select" class="admin-select" style="width: 100%;">
                            ${allSubjects.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group" style="flex: 1; min-width: 200px;">
                        <label>Навчальна група</label>
                        <select id="hw-group-select" class="admin-select" style="width: 100%;">
                            ${Object.keys(groupedStudents).map(g => `<option value="${g}">${g}</option>`).join('')}
                        </select>
                    </div>
                </div>
            </div>
            
            <div class="admin-card" style="margin-top: 20px;">
                <div class="admin-card-header">
                    <h3>Нове домашнє завдання</h3>
                </div>
                <div class="admin-controls" style="align-items: flex-end;">
                    <div class="form-group" style="flex: 1; min-width: 150px;">
                        <label>Дата заняття</label>
                        <input type="date" id="hw-new-date" class="admin-input" style="width: 100%;" value="${new Date().toISOString().split('T')[0]}">
                    </div>
                    <div class="form-group" style="flex: 3; min-width: 300px;">
                        <label>Текст завдання</label>
                        <textarea id="hw-new-text" class="admin-input" style="width: 100%; height: 44px; resize: none; padding-top: 10px;" placeholder="Наприклад: Прочитати розділ 5 і відповісти на питання"></textarea>
                    </div>
                    <div class="form-group">
                        <button class="btn-primary" onclick="postHomework()" style="height: 44px; min-width: 120px;">Опублікувати</button>
                    </div>
                </div>
            </div>

            <div class="admin-card" style="margin-top: 20px;">
                <div class="admin-card-header">
                    <h3>Стрічка опублікованих завдань</h3>
                </div>
                <div id="hw-feed-container" class="hw-feed-scroll-container"></div>
            </div>
        `;
        mainContent.innerHTML = html;
        
        document.getElementById('hw-subject-select').addEventListener('change', fetchHomeworkFeed);
        document.getElementById('hw-group-select').addEventListener('change', fetchHomeworkFeed);
        
        if (allSubjects.length && Object.keys(groupedStudents).length) {
            fetchHomeworkFeed();
        }
    } catch (e) {
        mainContent.innerHTML = `<p style="color:red;">Помилка: ${e.message}</p>`;
    }
}

window.fetchHomeworkFeed = async function() {
    const subjId = document.getElementById('hw-subject-select').value;
    const groupName = document.getElementById('hw-group-select').value;
    const container = document.getElementById('hw-feed-container');
    
    container.innerHTML = '<div class="loading-spinner-container"><div class="spinner"></div></div>';
    
    try {
        const res = await fetch(`/api/teacher/homeworks?subject_id=${subjId}&group_name=${encodeURIComponent(groupName)}`);
        const hws = await res.json();
        
        if (hws.length === 0) {
            container.innerHTML = '<p style="color: var(--clr-grey); text-align: center; padding: 20px;">Стрічка порожня. Опублікуйте перше домашнє завдання!</p>';
            return;
        }
        
        let feedHtml = '';
        for (let hw of hws) {
            const isOwner = window.currentUser && window.currentUser.id === hw.staff_id;
            const isAdminOrManager = window.currentUser && (window.currentUser.role === 'admin' || window.currentUser.role === 'manager');
            const canModify = isOwner || isAdminOrManager;

            const actionButtons = canModify ? `
                <div class="hw-card-actions">
                    <button class="btn-edit-hw" onclick="editHomework(${hw.id}, \`${hw.text.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\n/g, '\\n').replace(/"/g, '&quot;')}\`)">Редагувати</button>
                    <button class="btn-delete-hw" onclick="deleteHomework(${hw.id})">Видалити</button>
                </div>
            ` : '';

            feedHtml += `
                <div class="hw-card">
                    <div class="hw-card-header">
                        <span class="hw-card-date">📅 Дата: ${hw.date}</span>
                        ${actionButtons}
                    </div>
                    <div class="hw-card-text">${hw.text}</div>
                    <div class="hw-card-footer">
                        <span>✍️ Автор: <strong class="hw-teacher-name">${hw.teacher_name || "Невідомий викладач"}</strong></span>
                    </div>
                </div>
            `;
        }
        container.innerHTML = feedHtml;
    } catch (e) {
        container.innerHTML = `<p style="color:red; text-align: center; padding: 20px;">Помилка: ${e.message}</p>`;
    }
}

window.postHomework = async function() {
    const subjId = document.getElementById('hw-subject-select').value;
    const groupName = document.getElementById('hw-group-select').value;
    const date = document.getElementById('hw-new-date').value;
    const text = document.getElementById('hw-new-text').value.trim();
    const btn = document.querySelector('[onclick="postHomework()"]');
    
    if (!text) {
        showToast('Введіть текст завдання!', 'error');
        return;
    }

    // Захист від подвійного кліку
    if (btn) { btn.disabled = true; btn.textContent = 'Публікація...'; }
    
    try {
        const res = await fetch('/api/teacher/homeworks', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
                subject_id: parseInt(subjId),
                group_name: groupName,
                date: date,
                text: text
            })
        });
        
        if (res.ok) {
            document.getElementById('hw-new-text').value = '';
            showToast('Домашнє завдання опубліковано!', 'success');
            fetchHomeworkFeed();
        } else {
            const err = await res.json();
            showToast('Помилка: ' + (err.detail || 'Невідома помилка'), 'error');
        }
    } catch (e) {
        showToast('Помилка мережі', 'error');
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Опублікувати'; }
    }
}

window.deleteHomework = async function(id) {
    if (!confirm('Видалити це завдання?')) return;
    try {
        const res = await fetch(`/api/teacher/homeworks/${id}`, { method: 'DELETE' });
        if (res.ok) {
            fetchHomeworkFeed();
        } else {
            const err = await res.json();
            alert('Помилка при видаленні: ' + (err.detail || 'Невідома помилка'));
        }
    } catch (e) {
        alert('Помилка мережі при видаленні');
    }
}

window.editHomework = function(id, currentText) {
    // Create modal element
    const modalDiv = document.createElement('div');
    modalDiv.className = 'modal-overlay show';
    modalDiv.id = 'edit-hw-modal';
    
    modalDiv.innerHTML = `
        <div class="modal-content" style="max-width: 500px;">
            <div class="modal-header">
                <h3>Редагувати домашнє завдання</h3>
                <p>Змініть опис завдання та збережіть зміни.</p>
            </div>
            <div class="form-group">
                <label for="edit-hw-text">Текст завдання</label>
                <textarea id="edit-hw-text" class="admin-input" style="width: 100%; height: 120px; resize: vertical; margin-top: 5px;">${currentText}</textarea>
            </div>
            <div class="modal-actions">
                <button class="btn-secondary" onclick="closeEditModal()">Скасувати</button>
                <button class="btn-primary" onclick="submitEditHomework(${id})">Зберегти</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modalDiv);
};

window.closeEditModal = function() {
    const modal = document.getElementById('edit-hw-modal');
    if (modal) {
        modal.remove();
    }
};

window.submitEditHomework = async function(id) {
    const textVal = document.getElementById('edit-hw-text').value.trim();
    if (!textVal) {
        alert('Будь ласка, введіть текст завдання!');
        return;
    }
    
    try {
        const res = await fetch(`/api/teacher/homeworks/${id}`, {
            method: 'PUT',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ text: textVal })
        });
        
        if (res.ok) {
            closeEditModal();
            fetchHomeworkFeed();
        } else {
            const err = await res.json();
            alert('Помилка редагування: ' + (err.detail || 'Невідома помилка'));
        }
    } catch (e) {
        alert('Помилка мережі при редагуванні.');
    }
};

/**
 * ============================================================
 * TOAST-СИСТЕМА СПОВІЩЕНЬ
 * Глобальна функція для відображення красивих toast-повідомлень
 * замість браузерних alert().
 * ============================================================
 */
function showToast(message, type = 'success') {
    // Створюємо контейнер якщо ще не існує
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    // Іконка залежно від типу
    const icon = type === 'success' ? '✓' : type === 'error' ? '✗' : 'ℹ';
    toast.innerHTML = `<span class="toast-icon">${icon}</span><span class="toast-msg">${message}</span>`;

    container.appendChild(toast);

    // Анімація появи
    requestAnimationFrame(() => toast.classList.add('show'));

    // Автозникнення через 3.5с
    setTimeout(() => {
        toast.classList.remove('show');
        toast.classList.add('hide');
        setTimeout(() => toast.remove(), 400);
    }, 3500);
}

/**
 * ============================================================
 * РОЗДІЛ ЗАЯВОК НА ВІДСУТНІСТЬ
 * Відображає список заявок 'На розгляді' з кнопками
 * Схвалити / Відхилити, Empty State якщо заявок немає.
 * ============================================================
 */
async function loadAbsenceRequests() {
    document.getElementById('page-title').textContent = 'Заявки на відсутність';
    const mainContent = document.getElementById('admin-content');
    mainContent.innerHTML = '<div class="loading-spinner-container"><div class="spinner"></div><p>Завантаження заявок...</p></div>';

    try {
        const res = await fetch('/api/teacher/absence-requests');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const requests = await res.json();

        if (requests.length === 0) {
            // Empty State
            mainContent.innerHTML = `
                <div class="empty-state-box">
                    <div class="empty-state-icon">🎉</div>
                    <h3>Усі заявки розглянуто</h3>
                    <p>Нових заявок на відсутність немає. Студенти не мають непрочитаних звернень.</p>
                </div>
            `;
            // Скидаємо бейдж
            const badge = document.getElementById('absence-badge');
            if (badge) badge.style.display = 'none';
            return;
        }

        // Маппінг причин на людський текст
        const reasonMap = {
            'illness': '🤒 Хвороба',
            'family':  '👨‍👩‍👧 Сімейні обставини',
            'other':   '📝 Особисті причини'
        };

        const cardsHtml = requests.map(r => `
            <div class="absence-card" id="absence-card-${r.id}">
                <div class="absence-card-left">
                    <div class="absence-student-name">${r.student_name}</div>
                    <div class="absence-meta">
                        <span class="absence-tag group-tag">${r.group_name}</span>
                        <span class="absence-tag date-tag">📅 ${r.absence_date}</span>
                        <span class="absence-tag reason-tag">${reasonMap[r.reason] || r.reason}</span>
                    </div>
                    ${r.description ? `<div class="absence-description">"${r.description}"</div>` : ''}
                    ${r.file_name ? `<div class="absence-file">📎 ${r.file_name}</div>` : ''}
                    <div class="absence-submitted">Подано: ${r.submitted_at}</div>
                </div>
                <div class="absence-card-actions">
                    <button class="btn-approve" id="btn-approve-${r.id}"
                            onclick="handleAbsenceDecision(${r.id}, 'approve')">
                        ✓ Схвалити
                    </button>
                    <button class="btn-reject" id="btn-reject-${r.id}"
                            onclick="handleAbsenceDecision(${r.id}, 'reject')">
                        ✗ Відхилити
                    </button>
                </div>
            </div>
        `).join('');

        mainContent.innerHTML = `
            <div class="admin-card">
                <div class="admin-card-header">
                    <h3>Заявки на розгляді <span class="absence-count-badge">${requests.length}</span></h3>
                    <p style="color: var(--clr-grey); font-size: 0.85rem; margin: 0;">Натисніть Схвалити або Відхилити. Дані автоматично оновляться у студента.</p>
                </div>
                <div class="absence-cards-container">
                    ${cardsHtml}
                </div>
            </div>
        `;

    } catch (e) {
        mainContent.innerHTML = `<p style="color:red; padding: 20px;">Помилка завантаження заявок: ${e.message}</p>`;
    }
}

/**
 * Обробляє рішення по заявці (approve / reject).
 * Після успішного запиту картка зникає з анімацією.
 */
window.handleAbsenceDecision = async function(requestId, action) {
    const card = document.getElementById(`absence-card-${requestId}`);
    const btnApprove = document.getElementById(`btn-approve-${requestId}`);
    const btnReject  = document.getElementById(`btn-reject-${requestId}`);

    // Блокуємо обидві кнопки
    [btnApprove, btnReject].forEach(b => { if (b) b.disabled = true; });
    if (btnApprove) btnApprove.textContent = action === 'approve' ? 'Збереження...' : '✓ Схвалити';
    if (btnReject)  btnReject.textContent  = action === 'reject'  ? 'Збереження...' : '✗ Відхилити';

    const endpoint = `/api/teacher/absence-requests/${requestId}/${action}`;

    try {
        const res = await fetch(endpoint, { method: 'POST' });
        if (!res.ok) {
            const err = await res.json();
            throw new Error(err.detail || 'Невідома помилка');
        }

        const msg = action === 'approve'
            ? 'Заявку схвалено — пропуск відмічено як поважний (П)'
            : 'Заявку відхилено — пропуск відмічено як Н';

        showToast(msg, action === 'approve' ? 'success' : 'error');

        // Анімація зникнення картки
        if (card) {
            card.style.transition = 'all 0.4s ease';
            card.style.opacity = '0';
            card.style.transform = 'translateX(30px)';
            setTimeout(() => {
                card.remove();
                // Перевіряємо чи залишились картки
                const remaining = document.querySelectorAll('.absence-card');
                if (remaining.length === 0) {
                    loadAbsenceRequests(); // Перезавантажуємо щоб показати Empty State
                }
            }, 400);
        }

        // Оновлюємо бейдж
        loadAbsenceBadge();

    } catch (e) {
        showToast('Помилка: ' + e.message, 'error');
        // Розблоковуємо кнопки
        [btnApprove, btnReject].forEach(b => { if (b) b.disabled = false; });
        if (btnApprove) btnApprove.textContent = '✓ Схвалити';
        if (btnReject)  btnReject.textContent  = '✗ Відхилити';
    }
};

/**
 * Завантажує кількість нових заявок та відображає бейдж у навігації.
 */
async function loadAbsenceBadge() {
    try {
        const res = await fetch('/api/teacher/absence-requests');
        if (!res.ok) return;
        const data = await res.json();
        const badge = document.getElementById('absence-badge');
        if (!badge) return;
        if (data.length > 0) {
            badge.textContent = data.length;
            badge.style.display = 'inline-flex';
        } else {
            badge.style.display = 'none';
        }
    } catch (e) {
        console.warn('Не вдалося завантажити бейдж заявок:', e);
    }
}

/**
 * Плейсхолдер для розділів, що в розробці (Phase 2)
 */
function loadPlaceholder(title) {
    document.getElementById('page-title').textContent = title;
    const mainContent = document.getElementById('admin-content');
    mainContent.innerHTML = `
        <div class="admin-card">
            <div class="admin-card-header">
                <h3>Розділ "${title}" у розробці</h3>
            </div>
            <p>Цей функціонал буде реалізовано на наступному етапі (Phase 2).</p>
        </div>
    `;
}

let allStudentsList = [];
let allStaffList = [];
let allGroupsList = [];;

async function loadUsersManagement() {
    document.getElementById('page-title').textContent = 'Управління користувачами';
    const mainContent = document.getElementById('admin-content');
    
    // Перевіряємо рівень доступу
    const role = window.currentUser ? window.currentUser.role : 'teacher';
    if (role !== 'admin' && role !== 'manager') {
        mainContent.innerHTML = '<p style="color:red; padding: 20px;">Доступ заборонено.</p>';
        return;
    }
    
    const staffTabHtml = role === 'admin' ? `<button class="tab-btn" id="tab-staff" onclick="switchUserTab('staff')" style="padding: 10px 20px; border:none; background:none; font-weight:bold; cursor:pointer; color: var(--clr-grey);">Управління персоналом</button>` : '';

    mainContent.innerHTML = `
        <div class="admin-card">
            <div class="tabs-header" style="display:flex; gap:10px; border-bottom:1px solid #eaeaea; padding-bottom:10px; margin-bottom: 20px;">
                <button class="tab-btn active" id="tab-students" onclick="switchUserTab('students')" style="padding: 10px 20px; border:none; background:none; font-weight:bold; cursor:pointer; border-bottom: 2px solid var(--clr-primary); color: var(--clr-primary);">Управління студентами</button>
                ${staffTabHtml}
            </div>
            
            <!-- Вкладка студентів -->
            <div id="students-tab-content" class="tab-content active">
                <div class="admin-controls" style="margin-bottom: 15px; justify-content: space-between;">
                    <div style="display:flex; gap: 10px; flex: 1;">
                        <input type="text" id="student-search" class="admin-input" placeholder="Пошук за ПІБ або логіном..." oninput="filterStudents()" style="max-width: 300px;">
                        <select id="student-group-filter" class="admin-select" onchange="filterStudents()" style="max-width: 200px;">
                            <option value="">Всі групи</option>
                        </select>
                    </div>
                    <button class="btn-primary" onclick="showStudentModal()">+ Додати студента</button>
                </div>
                <div class="admin-table-wrapper">
                    <table class="admin-table">
                        <thead>
                            <tr>
                                <th>Логін</th>
                                <th>ПІБ</th>
                                <th>Група</th>
                                <th>Курс</th>
                                <th style="width: 150px;">Дії</th>
                            </tr>
                        </thead>
                        <tbody id="students-table-body">
                            <tr><td colspan="5" style="text-align:center;">Завантаження...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- Вкладка персоналу -->
            <div id="staff-tab-content" class="tab-content" style="display:none;">
                <div class="admin-controls" style="margin-bottom: 15px; justify-content: space-between;">
                    <input type="text" id="staff-search" class="admin-input" placeholder="Пошук за ПІБ або логіном..." oninput="filterStaff()" style="max-width: 300px;">
                    <button class="btn-primary" onclick="showStaffModal()">+ Додати співробітника</button>
                </div>
                <div class="admin-table-wrapper">
                    <table class="admin-table">
                        <thead>
                            <tr>
                                <th>Логін</th>
                                <th>ПІБ</th>
                                <th>Рівень доступу</th>
                                <th style="width: 150px;">Дії</th>
                            </tr>
                        </thead>
                        <tbody id="staff-table-body">
                            <tr><td colspan="4" style="text-align:center;">Завантаження...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    `;

    await fetchStudentsList();
}

window.switchUserTab = async function(tabName) {
    const role = window.currentUser ? window.currentUser.role : 'teacher';
    
    // Оновлюємо UI кнопок вкладок
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.style.borderBottom = 'none';
        btn.style.color = 'var(--clr-grey)';
    });
    const activeBtn = document.getElementById('tab-' + tabName);
    if(activeBtn) {
        activeBtn.style.borderBottom = '2px solid var(--clr-primary)';
        activeBtn.style.color = 'var(--clr-primary)';
    }

    // Показуємо потрібний контент
    document.getElementById('students-tab-content').style.display = tabName === 'students' ? 'block' : 'none';
    document.getElementById('staff-tab-content').style.display = tabName === 'staff' ? 'block' : 'none';

    if (tabName === 'students') {
        await fetchStudentsList();
    } else if (tabName === 'staff' && role === 'admin') {
        await fetchStaffList();
    }
};

// --- STUDENT MANAGEMENT LOGIC ---

async function fetchStudentsList() {
    try {
        const res = await fetch('/api/admin/students');
        if (!res.ok) throw new Error('Failed to load students');
        allStudentsList = await res.json();
        
        // Отримуємо всі групи
        try {
            const gRes = await fetch('/api/admin/groups');
            if (gRes.ok) allGroupsList = await gRes.json();
        } catch(e) {}

        // Populate group filter
        const groups = allGroupsList.length > 0 ? allGroupsList.map(g => g.name) : [...new Set(allStudentsList.map(s => s.GroupName))];
        const groupSelect = document.getElementById('student-group-filter');
        const currentVal = groupSelect.value;
        groupSelect.innerHTML = '<option value="">Всі групи</option>' + groups.map(g => `<option value="${g}">${g}</option>`).join('');
        groupSelect.value = currentVal;

        renderStudentsTable();
    } catch (e) {
        console.error(e);
        document.getElementById('students-table-body').innerHTML = `<tr><td colspan="5" style="color:red; text-align:center;">Помилка завантаження</td></tr>`;
    }
}

window.filterStudents = function() {
    renderStudentsTable();
};

function renderStudentsTable() {
    const searchStr = document.getElementById('student-search').value.toLowerCase();
    const groupFilter = document.getElementById('student-group-filter').value;
    
    const filtered = allStudentsList.filter(s => 
        (s.FullName.toLowerCase().includes(searchStr) || s.Login.toLowerCase().includes(searchStr)) &&
        (groupFilter === '' || s.GroupName === groupFilter)
    );

    const tbody = document.getElementById('students-table-body');
    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Студентів не знайдено</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map(s => `
        <tr>
            <td>${s.Login}</td>
            <td style="font-weight: 500;">${s.FullName}</td>
            <td><span class="absence-tag group-tag">${s.GroupName}</span></td>
            <td>${s.Course}</td>
            <td>
                <div style="display:flex; gap:5px;">
                    <button class="btn-edit-hw" onclick="showStudentModal(${s.Id})" style="padding:4px 8px; font-size:0.8rem;">Редагувати</button>
                    <button class="btn-delete-hw" onclick="deleteStudent(${s.Id})" style="padding:4px 8px; font-size:0.8rem;">Видалити</button>
                </div>
            </td>
        </tr>
    `).join('');
}

window.showStudentModal = function(id = null) {
    const isEdit = id !== null;
    let st = { Login: '', FullName: '', Specialization: '', Course: 1, GroupName: '', AdmissionYear: new Date().getFullYear(), JournalNumber: 1 };
    if (isEdit) {
        st = allStudentsList.find(s => s.Id === id) || st;
    }

    const modalDiv = document.createElement('div');
    modalDiv.className = 'modal-overlay show';
    modalDiv.id = 'student-modal';
    
    const groupsFallback = allGroupsList.length > 0 ? allGroupsList.map(g => g.name) : [...new Set(allStudentsList.map(s => s.GroupName))];
    const groupOptions = groupsFallback.map(g => `<option value="${g}" ${st.GroupName === g ? 'selected' : ''}>${g}</option>`).join('');

    modalDiv.innerHTML = `
        <div class="modal-content" style="max-width: 500px;">
            <div class="modal-header">
                <h3>${isEdit ? 'Редагувати студента' : 'Додати студента'}</h3>
                <button class="profile-modal-close" onclick="document.getElementById('student-modal').remove()">&times;</button>
            </div>
            <div style="display:flex; flex-direction:column; gap:10px; margin-top: 15px;">
                <div><label>Логін</label><input type="text" id="mod-st-login" class="admin-input" value="${st.Login}" style="width:100%;"></div>
                <div><label>Пароль ${isEdit ? '(залиште пустим, щоб не змінювати)' : '*'}</label><input type="password" id="mod-st-password" class="admin-input" style="width:100%;"></div>
                <div><label>ПІБ</label><input type="text" id="mod-st-fullname" class="admin-input" value="${st.FullName}" style="width:100%;"></div>
                <div style="display:flex; gap:10px;">
                    <div style="flex:1;"><label>Спеціальність</label><input type="text" id="mod-st-spec" class="admin-input" value="${st.Specialization}" style="width:100%; min-width:0;"></div>
                    <div style="flex:1;">
                        <label>Група</label>
                        <select id="mod-st-group" class="admin-select" style="width:100%; min-width:0;">
                            ${groupOptions}
                        </select>
                    </div>
                </div>
                <div style="display:flex; gap:10px;">
                    <div style="flex:1;"><label>Курс</label><input type="number" id="mod-st-course" class="admin-input" value="${st.Course}" min="1" max="6" style="width:100%; min-width:0;"></div>
                    <div style="flex:1;"><label>Рік вступу</label><input type="number" id="mod-st-year" class="admin-input" value="${st.AdmissionYear}" style="width:100%; min-width:0;"></div>
                    <div style="flex:1;"><label>№ в журналі</label><input type="number" id="mod-st-journal" class="admin-input" value="${st.JournalNumber}" min="1" style="width:100%; min-width:0;"></div>
                </div>
            </div>
            <div class="modal-actions" style="margin-top: 20px;">
                <button class="btn-secondary" onclick="document.getElementById('student-modal').remove()">Скасувати</button>
                <button class="btn-primary" onclick="saveStudent(${id})">Зберегти</button>
            </div>
        </div>
    `;
    document.body.appendChild(modalDiv);
};

window.saveStudent = async function(id) {
    const payload = {
        login: document.getElementById('mod-st-login').value.trim(),
        full_name: document.getElementById('mod-st-fullname').value.trim(),
        specialization: document.getElementById('mod-st-spec').value.trim(),
        group_name: document.getElementById('mod-st-group').value.trim(),
        course: parseInt(document.getElementById('mod-st-course').value) || 1,
        admission_year: parseInt(document.getElementById('mod-st-year').value) || 2024,
        journal_number: parseInt(document.getElementById('mod-st-journal').value) || 1
    };
    const pwd = document.getElementById('mod-st-password').value;
    if (pwd) payload.password = pwd;
    
    if (!payload.login || !payload.full_name || !payload.group_name) {
        showToast("Заповніть всі обов'язкові поля", 'error');
        return;
    }
    if (id === null && !payload.password) {
        showToast("Пароль обов'язковий для нових студентів", 'error');
        return;
    }

    try {
        const method = id ? 'PUT' : 'POST';
        const url = id ? `/api/admin/students/${id}` : '/api/admin/students';
        const res = await fetch(url, {
            method: method,
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(payload)
        });
        if (res.ok) {
            showToast('Студента збережено', 'success');
            document.getElementById('student-modal').remove();
            await fetchStudentsList();
        } else {
            const err = await res.json();
            showToast('Помилка: ' + (err.detail || 'Невдало'), 'error');
        }
    } catch(e) {
        showToast('Помилка мережі', 'error');
    }
};

window.deleteStudent = async function(id) {
    if (!confirm('Ви дійсно хочете видалити цього студента?')) return;
    try {
        const res = await fetch(`/api/admin/students/${id}`, { method: 'DELETE' });
        if (res.ok) {
            showToast('Студента видалено', 'success');
            await fetchStudentsList();
        } else {
            const err = await res.json();
            showToast('Помилка: ' + (err.detail || 'Невдало'), 'error');
        }
    } catch(e) {
        showToast('Помилка мережі', 'error');
    }
};

// --- STAFF MANAGEMENT LOGIC ---

async function fetchStaffList() {
    try {
        const res = await fetch('/api/admin/staff');
        if (!res.ok) throw new Error('Failed to load staff');
        allStaffList = await res.json();
        renderStaffTable();
    } catch (e) {
        console.error(e);
        document.getElementById('staff-table-body').innerHTML = `<tr><td colspan="4" style="color:red; text-align:center;">Помилка завантаження</td></tr>`;
    }
}

window.filterStaff = function() {
    renderStaffTable();
};

function renderStaffTable() {
    const searchStr = document.getElementById('staff-search').value.toLowerCase();
    const filtered = allStaffList.filter(s => 
        s.FullName.toLowerCase().includes(searchStr) || s.Login.toLowerCase().includes(searchStr)
    );

    const tbody = document.getElementById('staff-table-body');
    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Співробітників не знайдено</td></tr>';
        return;
    }

    const badgeColors = {
        'teacher': 'background: #e2e8f0; color: #4a5568;', // сірий
        'manager': 'background: #fefcbf; color: #b7791f;', // жовтий
        'admin': 'background: #fed7d7; color: #c53030;'    // червоний
    };
    
    const roleNames = {
        'teacher': 'Викладач (Рівень 1)',
        'manager': 'Менеджер (Рівень 2)',
        'admin': 'Адміністратор (Рівень 3)'
    };

    tbody.innerHTML = filtered.map(s => `
        <tr>
            <td>${s.Login}</td>
            <td style="font-weight: 500;">${s.FullName}</td>
            <td><span class="absence-tag" style="${badgeColors[s.Role]} border:none; border-radius: 4px; padding: 4px 8px; font-size:0.8rem; font-weight:600;">${roleNames[s.Role] || s.Role}</span></td>
            <td>
                <div style="display:flex; gap:5px;">
                    <button class="btn-edit-hw" onclick="showStaffModal(${s.Id})" style="padding:4px 8px; font-size:0.8rem;">Редагувати</button>
                    ${window.currentUser && window.currentUser.id !== s.Id ? `<button class="btn-delete-hw" onclick="deleteStaff(${s.Id})" style="padding:4px 8px; font-size:0.8rem;">Видалити</button>` : ''}
                </div>
            </td>
        </tr>
    `).join('');
}

window.showStaffModal = function(id = null) {
    const isEdit = id !== null;
    let st = { Login: '', FullName: '', Role: 'teacher' };
    if (isEdit) {
        st = allStaffList.find(s => s.Id === id) || st;
    }

    const modalDiv = document.createElement('div');
    modalDiv.className = 'modal-overlay show';
    modalDiv.id = 'staff-modal';
    
    modalDiv.innerHTML = `
        <div class="modal-content" style="max-width: 400px;">
            <div class="modal-header">
                <h3>${isEdit ? 'Редагувати співробітника' : 'Додати співробітника'}</h3>
                <button class="profile-modal-close" onclick="document.getElementById('staff-modal').remove()">&times;</button>
            </div>
            <div style="display:flex; flex-direction:column; gap:10px; margin-top: 15px;">
                <div><label>Логін</label><input type="text" id="mod-staff-login" class="admin-input" value="${st.Login}" style="width:100%;"></div>
                <div><label>Пароль ${isEdit ? '(залиште пустим, щоб не змінювати)' : '*'}</label><input type="password" id="mod-staff-password" class="admin-input" style="width:100%;"></div>
                <div><label>ПІБ</label><input type="text" id="mod-staff-fullname" class="admin-input" value="${st.FullName}" style="width:100%;"></div>
                <div>
                    <label>Рівень доступу</label>
                    <select id="mod-staff-role" class="admin-select" style="width:100%;">
                        <option value="teacher" ${st.Role === 'teacher' ? 'selected' : ''}>Викладач (Рівень 1)</option>
                        <option value="manager" ${st.Role === 'manager' ? 'selected' : ''}>Менеджер (Рівень 2)</option>
                        <option value="admin" ${st.Role === 'admin' ? 'selected' : ''}>Адміністратор (Рівень 3)</option>
                    </select>
                </div>
            </div>
            <div class="modal-actions" style="margin-top: 20px;">
                <button class="btn-secondary" onclick="document.getElementById('staff-modal').remove()">Скасувати</button>
                <button class="btn-primary" onclick="saveStaff(${id})">Зберегти</button>
            </div>
        </div>
    `;
    document.body.appendChild(modalDiv);
};

window.saveStaff = async function(id) {
    const payload = {
        login: document.getElementById('mod-staff-login').value.trim(),
        full_name: document.getElementById('mod-staff-fullname').value.trim(),
        role: document.getElementById('mod-staff-role').value
    };
    const pwd = document.getElementById('mod-staff-password').value;
    if (pwd) payload.password = pwd;
    
    if (!payload.login || !payload.full_name) {
        showToast("Заповніть всі обов'язкові поля", 'error');
        return;
    }
    if (id === null && !payload.password) {
        showToast("Пароль обов'язковий для нових співробітників", 'error');
        return;
    }

    try {
        const method = id ? 'PUT' : 'POST';
        const url = id ? `/api/admin/staff/${id}` : '/api/admin/staff';
        const res = await fetch(url, {
            method: method,
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(payload)
        });
        if (res.ok) {
            showToast('Співробітника збережено', 'success');
            document.getElementById('staff-modal').remove();
            await fetchStaffList();
        } else {
            const err = await res.json();
            showToast('Помилка: ' + (err.detail || 'Невдало'), 'error');
        }
    } catch(e) {
        showToast('Помилка мережі', 'error');
    }
};

window.deleteStaff = async function(id) {
    if (!confirm('Ви дійсно хочете видалити цього співробітника?')) return;
    try {
        const res = await fetch(`/api/admin/staff/${id}`, { method: 'DELETE' });
        if (res.ok) {
            showToast('Співробітника видалено', 'success');
            await fetchStaffList();
        } else {
            const err = await res.json();
            showToast('Помилка: ' + (err.detail || 'Невдало'), 'error');
        }
    } catch(e) {
        showToast('Помилка мережі', 'error');
    }
};

/**
 * Відображає модальне вікно профілю викладача/адміністратора
 */
function showAdminProfileModal(data, roleName) {
    const existingModal = document.getElementById("profile-details-modal-overlay");
    if (existingModal) {
        existingModal.remove();
    }

    const overlay = document.createElement("div");
    overlay.className = "profile-modal-overlay";
    overlay.id = "profile-details-modal-overlay";

    let gridContent = `
        <div class="profile-modal-info-item">
            <span class="profile-modal-info-label">Логін</span>
            <span class="profile-modal-info-value">${data.login}</span>
        </div>
        <div class="profile-modal-info-item">
            <span class="profile-modal-info-label">Рівень системи</span>
            <span class="profile-modal-info-value">${roleName}</span>
        </div>
        <div class="profile-modal-info-item" style="grid-column: span 2;">
            <span class="profile-modal-info-label">Роль</span>
            <span class="profile-modal-info-value">${data.role}</span>
        </div>
    `;

    overlay.innerHTML = `
        <div class="profile-modal">
            <div class="profile-modal-header">
                <span class="profile-modal-title">Профіль викладача</span>
                <button class="profile-modal-close" id="modal-close-btn">&times;</button>
            </div>
            <div class="profile-modal-body">
                <div class="profile-modal-avatar-section">
                    <div class="profile-modal-avatar-circle">
                        <svg viewBox="0 0 24 24">
                            <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
                        </svg>
                    </div>
                    <div class="profile-modal-student-name">${data.full_name}</div>
                    <div class="profile-modal-student-role">${roleName}</div>
                </div>
                <div class="profile-modal-info-grid">
                    ${gridContent}
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);

    // Анімація появи
    setTimeout(() => {
        overlay.classList.add("show");
    }, 10);

    const closeModal = () => {
        overlay.classList.remove("show");
        setTimeout(() => {
            overlay.remove();
        }, 300);
    };

    overlay.querySelector("#modal-close-btn").addEventListener("click", closeModal);
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) {
            closeModal();
        }
    });
}

// ==========================================
// КОНСТРУКТОР РОЗКЛАДУ (SCHEDULE BUILDER)
// ==========================================

let scheduleGroups = [];
let scheduleTeachers = [];
let scheduleSubjects = [];

async function loadScheduleManager() {
    document.getElementById('page-title').textContent = 'Розклад';
    const mainContent = document.getElementById('admin-content');
    
    mainContent.innerHTML = `
        <div class="admin-card">
            <div class="admin-card-header" style="display: flex; justify-content: space-between; align-items: center;">
                <h3>Конструктор розкладу</h3>
                <button class="btn btn-primary" id="btn-save-schedule" style="display:none; margin:0;">Зберегти розклад</button>
            </div>
            <div class="schedule-controls" style="margin-bottom: 20px;">
                <label for="schedule-group-select" style="font-weight: bold; margin-right: 10px;">Група:</label>
                <select id="schedule-group-select" class="form-select" style="max-width: 300px; display: inline-block;">
                    <option value="">-- Оберіть групу --</option>
                </select>
            </div>
            <div id="schedule-grid-container" class="schedule-grid-container" style="display:none; overflow-x: auto;">
                <!-- Grid goes here -->
            </div>
        </div>
    `;

    try {
        const [groupsRes, teachersRes, subjectsRes] = await Promise.all([
            fetch('/api/admin/groups'),
            fetch('/api/admin/teachers'),
            fetch('/api/teacher/subjects')
        ]);
        
        if (!groupsRes.ok || !teachersRes.ok || !subjectsRes.ok) {
            throw new Error("Не вдалося завантажити дані з сервера (HTTP Error)");
        }
        
        scheduleGroups = await groupsRes.json();
        scheduleTeachers = await teachersRes.json();
        scheduleSubjects = await subjectsRes.json();
        
        const groupSelect = document.getElementById('schedule-group-select');
        scheduleGroups.forEach(g => {
            const opt = document.createElement('option');
            opt.value = g.id;
            opt.textContent = g.name;
            groupSelect.appendChild(opt);
        });

        groupSelect.addEventListener('change', async (e) => {
            const groupId = e.target.value;
            if (!groupId) {
                document.getElementById('schedule-grid-container').style.display = 'none';
                document.getElementById('btn-save-schedule').style.display = 'none';
                return;
            }
            await renderScheduleGrid(groupId);
        });

        document.getElementById('btn-save-schedule').addEventListener('click', saveSchedule);

    } catch (err) {
        console.error("Error loading schedule data", err);
        mainContent.innerHTML += `<p style="color:red; margin-top:10px;">Помилка завантаження даних для конструктора</p>`;
    }
}

async function renderScheduleGrid(groupId) {
    const gridContainer = document.getElementById('schedule-grid-container');
    const saveBtn = document.getElementById('btn-save-schedule');
    
    gridContainer.innerHTML = '<div style="text-align:center; padding: 20px;">Завантаження...</div>';
    gridContainer.style.display = 'block';
    saveBtn.style.display = 'none';

    try {
        const res = await fetch(`/api/admin/schedule/${groupId}`);
        if (!res.ok) {
            const errBody = await res.json().catch(() => ({}));
            throw new Error(errBody.detail || `HTTP Error ${res.status}`);
        }
        const currentSchedule = await res.json();
        
        const days = ['Понеділок', 'Вівторок', 'Середа', 'Четвер', "П'ятниця"];
        
        let gridHTML = `<div class="schedule-builder-grid">`;
        
        days.forEach((dayName, dIndex) => {
            const dayNum = dIndex + 1;
            gridHTML += `
                <div class="schedule-day-card">
                    <div class="schedule-day-header">${dayName}</div>
                    <div class="schedule-lessons">
            `;
            
            for (let lessonNum = 1; lessonNum <= 4; lessonNum++) {
                const existingSlot = currentSchedule.find(s => s.day_of_week === dayNum && s.lesson_number === lessonNum);
                
                gridHTML += `
                        <div class="schedule-lesson-row" data-day="${dayNum}" data-lesson="${lessonNum}">
                            <div class="lesson-num">${lessonNum}</div>
                            <div class="lesson-inputs">
                                <select class="form-select subj-select" title="Предмет">
                                    <option value="">-- Предмет --</option>
                                    ${scheduleSubjects.map(sub => `<option value="${sub.id}" ${existingSlot && existingSlot.subject_id === sub.id ? 'selected' : ''}>${sub.name}</option>`).join('')}
                                </select>
                                <select class="form-select teach-select" title="Викладач">
                                    <option value="">-- Викладач --</option>
                                    ${scheduleTeachers.map(t => `<option value="${t.id}" ${existingSlot && existingSlot.teacher_id === t.id ? 'selected' : ''}>${t.full_name}</option>`).join('')}
                                </select>
                                <input type="text" class="form-input room-input" placeholder="Аудиторія" value="${existingSlot ? (existingSlot.room || '') : ''}" title="Аудиторія">
                            </div>
                        </div>
                `;
            }
            
            gridHTML += `
                    </div>
                </div>
            `;
        });
        
        gridHTML += `</div>`;
        gridContainer.innerHTML = gridHTML;
        saveBtn.style.display = 'inline-block';
        
    } catch (err) {
        console.error("Error fetching schedule", err);
        gridContainer.innerHTML = `<p style="color:red; text-align:center;">Помилка завантаження розкладу: ${err.message}</p>`;
    }
}

async function saveSchedule() {
    const groupId = document.getElementById('schedule-group-select').value;
    if (!groupId) return;
    
    const saveBtn = document.getElementById('btn-save-schedule');
    saveBtn.disabled = true;
    const oldText = saveBtn.textContent;
    saveBtn.textContent = 'Збереження...';
    
    const slots = [];
    const rows = document.querySelectorAll('.schedule-lesson-row');
    
    rows.forEach(row => {
        const day = parseInt(row.getAttribute('data-day'));
        const lesson = parseInt(row.getAttribute('data-lesson'));
        const subjId = row.querySelector('.subj-select').value;
        const teachId = row.querySelector('.teach-select').value;
        const room = row.querySelector('.room-input').value.trim();
        
        if (subjId && teachId) {
            slots.push({
                day_of_week: day,
                lesson_number: lesson,
                subject_id: parseInt(subjId),
                teacher_id: parseInt(teachId),
                room: room
            });
        }
    });
    
    try {
        const res = await fetch(`/api/admin/schedule/${groupId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(slots)
        });
        
        if (res.ok) {
            showToast('Розклад успішно збережено! Студентам групи надіслано сповіщення.', 'success');
        } else {
            const err = await res.json();
            showToast(`Помилка: ${err.detail || 'Невідома помилка'}`, 'error');
        }
    } catch (err) {
        console.error("Error saving schedule", err);
        showToast('Сталася помилка при збереженні.', 'error');
    } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = oldText;
    }
}

/**
 * Інтерфейс управління новинами (Manager / Admin)
 */
window.loadNewsManager = async function() {
    document.getElementById('page-title').textContent = 'Модерація новин';
    const mainContent = document.getElementById('admin-content');
    mainContent.innerHTML = '<div class="loading-spinner-container"><div class="spinner"></div><p>Завантаження новин...</p></div>';

    try {
        const res = await fetch('/api/news');
        const newsList = await res.json();
        
        let newsHtml = '';
        if (newsList.length === 0) {
            newsHtml = '<p style="color: var(--clr-grey); text-align: center; padding: 20px;">Новин ще немає.</p>';
        } else {
            newsHtml = newsList.map(item => {
                let commentsHtml = '';
                if (item.Comments && item.Comments.length > 0) {
                    commentsHtml = item.Comments.map(c => `
                        <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px; border-bottom: 1px solid #eee;">
                            <div>
                                <strong>${c.StudentName}</strong> <span style="font-size: 0.8em; color: gray;">[${c.CreatedAt}]</span>: <br> ${c.Text}
                            </div>
                            <button class="btn-delete-hw" style="padding: 4px 8px; font-size: 0.8rem; margin-left: 10px;" onclick="deleteNewsComment(${c.ID})">🗑️ Видалити</button>
                        </div>
                    `).join('');
                } else {
                    commentsHtml = '<p style="color: gray; font-size: 0.9em; margin: 0; padding: 8px;">Немає коментарів.</p>';
                }

                return `
                <div class="hw-card" style="margin-bottom: 15px;">
                    <div class="hw-card-header">
                        <span class="hw-card-date">🕒 Опубліковано: ${item.PublishedDate}</span>
                        <div class="hw-card-actions">
                            <button class="btn-edit-hw" onclick="editNews(${item.ID}, \`${item.Title.replace(/"/g, '&quot;')}\`, \`${item.Content.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\n/g, '\\n').replace(/"/g, '&quot;')}\`)">Редагувати</button>
                            <button class="btn-delete-hw" onclick="deleteNews(${item.ID})">Видалити</button>
                        </div>
                    </div>
                    <div style="padding: 15px 20px;">
                        <h4 style="margin-bottom: 10px; color: var(--clr-primary); font-size: 1.1rem;">${item.Title}</h4>
                        <div class="hw-card-text">${item.Content}</div>
                    </div>
                    <div class="hw-card-footer" style="flex-direction: column; align-items: flex-start; gap: 15px;">
                        <div style="display: flex; justify-content: space-between; width: 100%;">
                            <span>✍️ Автор: <strong>${item.Author}</strong></span>
                            <span>💬 Коментарів: ${item.Comments ? item.Comments.length : 0} | 📊 Реакцій: ${(item.Reactions.Happy || 0) + (item.Reactions.Angry || 0) + (item.Reactions.Sad || 0)}</span>
                        </div>
                        <div style="width: 100%; background: #f9f9f9; padding: 10px; border-radius: 8px; border: 1px solid #eaeaea;">
                            <h5 style="margin-bottom: 5px; color: var(--clr-dark); font-size: 0.95rem;">Коментарі:</h5>
                            ${commentsHtml}
                        </div>
                    </div>
                </div>
                `;
            }).join('');
        }

        const html = `
            <div class="admin-card">
                <div class="admin-card-header">
                    <h3>Створити новину</h3>
                </div>
                <div class="admin-controls" style="flex-direction: column; align-items: flex-start; gap: 10px;">
                    <input type="text" id="news-new-title" class="admin-input" style="width: 100%; font-size: 1.1rem;" placeholder="Заголовок новини">
                    <textarea id="news-new-content" class="admin-input" style="width: 100%; height: 100px; resize: vertical; padding-top: 10px;" placeholder="Текст новини..."></textarea>
                    <button class="btn-primary" onclick="submitNews()" style="align-self: flex-end;">Опублікувати новину</button>
                </div>
            </div>
            
            <div class="admin-card" style="margin-top: 20px;">
                <div class="admin-card-header">
                    <h3>Опубліковані новини</h3>
                </div>
                <div id="news-list-container">
                    ${newsHtml}
                </div>
            </div>
        `;
        mainContent.innerHTML = html;
        
    } catch (e) {
        mainContent.innerHTML = `<p style="color:red;">Помилка: ${e.message}</p>`;
    }
};

window.submitNews = async function() {
    const title = document.getElementById('news-new-title').value.trim();
    const content = document.getElementById('news-new-content').value.trim();
    
    if (!title || !content) {
        showToast('Будь ласка, заповніть заголовок та текст новини.', 'error');
        return;
    }
    
    try {
        const res = await fetch('/api/news', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, content })
        });
        
        if (res.ok) {
            showToast('Новину успішно опубліковано!', 'success');
            loadNewsManager(); // Refresh list
        } else {
            const err = await res.json();
            showToast('Помилка: ' + (err.detail || 'Невідома помилка'), 'error');
        }
    } catch (e) {
        showToast('Помилка мережі.', 'error');
    }
};

window.deleteNews = async function(id) {
    const modalDiv = document.createElement('div');
    modalDiv.className = 'modal-overlay show';
    modalDiv.innerHTML = `
        <div class="modal-content" style="max-width: 400px; text-align: center;">
            <h3 style="color: #e53e3e; margin-bottom: 15px;">⚠️ Видалення новини</h3>
            <p>Ви дійсно хочете назавжди видалити цю новину? Усі коментарі та реакції також будуть видалені.</p>
            <div class="modal-actions" style="margin-top: 25px; justify-content: center; gap: 15px;">
                <button class="btn-secondary" onclick="this.closest('.modal-overlay').remove()">Скасувати</button>
                <button class="btn-primary" style="background-color: #e53e3e;" onclick="confirmDeleteNews(${id}, this)">Видалити</button>
            </div>
        </div>
    `;
    document.body.appendChild(modalDiv);
};

window.confirmDeleteNews = async function(id, btnElement) {
    const modalDiv = btnElement.closest('.modal-overlay');
    try {
        const res = await fetch(`/api/news/${id}`, { method: 'DELETE' });
        if (res.ok) {
            showToast('Новину видалено.', 'success');
            modalDiv.remove();
            loadNewsManager();
        } else {
            const err = await res.json();
            showToast('Помилка: ' + (err.detail || 'Невідома помилка'), 'error');
        }
    } catch (e) {
        showToast('Помилка мережі.', 'error');
    }
};

window.editNews = function(id, currentTitle, currentContent) {
    const modalDiv = document.createElement('div');
    modalDiv.className = 'modal-overlay show';
    modalDiv.id = 'edit-news-modal';
    
    modalDiv.innerHTML = `
        <div class="modal-content" style="max-width: 600px;">
            <div class="modal-header">
                <h3>Редагувати новину</h3>
            </div>
            <div class="form-group" style="margin-bottom: 15px;">
                <label>Заголовок</label>
                <input type="text" id="edit-news-title" class="admin-input" style="width: 100%; margin-top: 5px;" value="${currentTitle.replace(/"/g, '&quot;')}">
            </div>
            <div class="form-group">
                <label>Текст новини</label>
                <textarea id="edit-news-content" class="admin-input" style="width: 100%; height: 150px; resize: vertical; margin-top: 5px;">${currentContent}</textarea>
            </div>
            <div class="modal-actions" style="margin-top: 20px;">
                <button class="btn-secondary" onclick="document.getElementById('edit-news-modal').remove()">Скасувати</button>
                <button class="btn-primary" onclick="submitEditNews(${id})">Зберегти</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modalDiv);
};

window.submitEditNews = async function(id) {
    const title = document.getElementById('edit-news-title').value.trim();
    const content = document.getElementById('edit-news-content').value.trim();
    
    if (!title || !content) {
        showToast('Заголовок і текст не можуть бути порожніми.', 'error');
        return;
    }
    
    try {
        const res = await fetch(`/api/news/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, content })
        });
        
        if (res.ok) {
            showToast('Новину оновлено.', 'success');
            document.getElementById('edit-news-modal').remove();
            loadNewsManager();
        } else {
            const err = await res.json();
            showToast('Помилка: ' + (err.detail || 'Невідома помилка'), 'error');
        }
    } catch (e) {
        showToast('Помилка мережі.', 'error');
    }
};

window.deleteNewsComment = async function(commentId) {
    const modalDiv = document.createElement('div');
    modalDiv.className = 'modal-overlay show';
    modalDiv.innerHTML = `
        <div class="modal-content" style="max-width: 400px; text-align: center;">
            <h3 style="color: #e53e3e; margin-bottom: 15px;">⚠️ Видалення коментаря</h3>
            <p>Ви дійсно хочете назавжди видалити цей коментар? Цю дію неможливо скасувати.</p>
            <div class="modal-actions" style="margin-top: 25px; justify-content: center; gap: 15px;">
                <button class="btn-secondary" onclick="this.closest('.modal-overlay').remove()">Скасувати</button>
                <button class="btn-primary" style="background-color: #e53e3e;" onclick="confirmDeleteComment(${commentId}, this)">Видалити</button>
            </div>
        </div>
    `;
    document.body.appendChild(modalDiv);
};

window.confirmDeleteComment = async function(commentId, btnElement) {
    const modalDiv = btnElement.closest('.modal-overlay');
    try {
        const res = await fetch(`/api/news/comments/${commentId}`, { method: 'DELETE' });
        if (res.ok) {
            showToast('Коментар успішно видалено.', 'success');
            modalDiv.remove();
            loadNewsManager();
        } else {
            const err = await res.json();
            showToast('Помилка: ' + (err.detail || 'Невідома помилка'), 'error');
        }
    } catch (e) {
        showToast('Помилка мережі.', 'error');
    }
};

window.loadGlobalSettings = async function() {
    document.getElementById('page-title').textContent = 'Глобальні налаштування';
    const mainContent = document.getElementById('admin-content');
    
    mainContent.innerHTML = '<div class="loading-spinner-container"><div class="spinner"></div><p>Завантаження налаштувань...</p></div>';
    
    let currentSettings = {};
    try {
        const res = await fetch('/api/settings');
        if (res.ok) {
            currentSettings = await res.json();
        }
    } catch (e) {
        console.error("Error loading settings", e);
        showToast('Не вдалося завантажити налаштування.', 'error');
    }
    
    const html = `
        <div class="admin-card">
            <div class="admin-card-header">
                <h3>Налаштування навчального процесу</h3>
            </div>
            <div class="admin-controls" style="flex-direction: column; gap: 15px; align-items: stretch;">
                <div style="display:flex; justify-content:space-between; align-items:center; width: 100%; border-bottom: 1px solid #eee; padding-bottom:10px; flex-wrap: wrap; gap: 10px;">
                    <div style="flex: 1; min-width: 250px;">
                        <strong style="color:var(--clr-dark);">Поточний навчальний семестр</strong>
                        <p style="color:var(--clr-grey); font-size: 0.85rem; margin-top:3px;">Встановлює семестр за замовчуванням для всієї системи</p>
                    </div>
                    <select id="setting-semester" class="admin-select" style="min-width:200px; max-width: 300px;" onchange="updateGlobalSetting('current_semester', this.value)">
                        <option value="2025-2026-1" ${currentSettings.current_semester === '2025-2026-1' ? 'selected' : ''}>2025/2026 - I семестр</option>
                        <option value="2025-2026-2" ${currentSettings.current_semester === '2025-2026-2' ? 'selected' : ''}>2025/2026 - II семестр</option>
                        <option value="2026-2027-1" ${currentSettings.current_semester === '2026-2027-1' ? 'selected' : ''}>2026/2027 - I семестр</option>
                    </select>
                </div>

                <div style="display:flex; justify-content:space-between; align-items:center; width: 100%; border-bottom: 1px solid #eee; padding-bottom:10px; flex-wrap: wrap; gap: 10px;">
                    <div style="flex: 1; min-width: 250px;">
                        <strong style="color:var(--clr-dark);">Блокування старих оцінок</strong>
                        <p style="color:var(--clr-grey); font-size: 0.85rem; margin-top:3px;">Заборонити викладачам редагувати оцінки старші за 7 днів</p>
                    </div>
                    <label class="switch" style="flex-shrink: 0;">
                      <input type="checkbox" id="setting-block-grades" ${currentSettings.block_old_grades ? 'checked' : ''} onchange="updateGlobalSetting('block_old_grades', this.checked)">
                      <span class="slider round"></span>
                    </label>
                </div>
                
                <div style="display:flex; justify-content:space-between; align-items:center; width: 100%; padding-bottom:10px; flex-wrap: wrap; gap: 10px;">
                    <div style="flex: 1; min-width: 250px;">
                        <strong style="color:var(--clr-dark);">Технічне обслуговування (Maintenance Mode)</strong>
                        <p style="color:var(--clr-grey); font-size: 0.85rem; margin-top:3px;">Тимчасово блокує доступ для студентів та викладачів (показує помилку на вході)</p>
                    </div>
                    <label class="switch" style="flex-shrink: 0;">
                      <input type="checkbox" id="setting-maintenance" ${currentSettings.maintenance_mode ? 'checked' : ''} onchange="updateGlobalSetting('maintenance_mode', this.checked)">
                      <span class="slider round"></span>
                    </label>
                </div>
            </div>
        </div>
        
        <div class="admin-card" style="margin-top:20px;">
            <div class="admin-card-header">
                <h3>Експорт та безпека даних</h3>
            </div>
            <div class="admin-controls" style="gap: 15px; flex-wrap: wrap;">
                <button class="btn-primary" onclick="downloadFile('/api/admin/backup')">📦 Створити Backup БД</button>
                <button class="btn-secondary" onclick="downloadFile('/api/admin/export/grades')">📊 Експорт всіх оцінок (Excel)</button>
            </div>
        </div>
    `;
    
    if (!document.getElementById('switch-styles')) {
        const style = document.createElement('style');
        style.id = 'switch-styles';
        style.innerHTML = `
        .switch { position: relative; display: inline-block; width: 50px; height: 26px; }
        .switch input { opacity: 0; width: 0; height: 0; }
        .slider { position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: #ccc; transition: .4s; }
        .slider:before { position: absolute; content: ""; height: 18px; width: 18px; left: 4px; bottom: 4px; background-color: white; transition: .4s; }
        input:checked + .slider { background-color: var(--clr-blue, #0C83C4); }
        input:checked + .slider:before { transform: translateX(24px); }
        .slider.round { border-radius: 34px; }
        .slider.round:before { border-radius: 50%; }
        `;
        document.head.appendChild(style);
    }

    mainContent.innerHTML = html;
};

window.updateGlobalSetting = async function(key, value) {
    try {
        const body = {};
        body[key] = value;
        const res = await fetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        
        if (res.ok) {
            if (key === 'maintenance_mode' && value === true) {
                showToast('Увага: режим технічного обслуговування активовано.', 'success');
            } else {
                showToast('Налаштування збережено!', 'success');
            }
        } else {
            const data = await res.json();
            showToast('Помилка: ' + (data.detail || 'Не вдалося зберегти'), 'error');
        }
    } catch (e) {
        showToast('Помилка мережі при збереженні.', 'error');
    }
};

window.downloadFile = function(url) {
    // Створюємо прихований лінк для завантаження
    const a = document.createElement('a');
    a.href = url;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast('Завантаження розпочато.', 'success');
};
