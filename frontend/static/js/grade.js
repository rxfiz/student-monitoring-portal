// -*- coding: utf-8 -*-
// grade.js
// Клієнтський скрипт для отримання оцінок студента, відображення загальної статистики та занять.
// Усі коментарі та тексти в інтерфейсі написані виключно українською мовою.

// Глобальні змінні: зберігаємо дані та назву активного предмета
window.allData = null;
window.activeSubject = "";

// Запускаємо завантаження після повної готовності DOM
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", fetchGradesAndRender);
} else {
    fetchGradesAndRender();
}

// ─────────────────────────────────────────────────────────────────────────────
// КРОК 1: Отримуємо дані з бекенду
// ─────────────────────────────────────────────────────────────────────────────
async function fetchGradesAndRender() {
    const tabsList = document.getElementById("subjects-tabs-list");

    try {
        const response = await fetch("/api/grades/current");

        if (!response.ok) {
            // Зчитуємо текст помилки від сервера
            const errData = await response.json().catch(() => ({}));
            const errMsg = errData.detail || `Сервер повернув код: ${response.status}`;
            throw new Error(errMsg);
        }

        const data = await response.json();
        console.log("Отримано від сервера:", data); // Дебаг-лог для перевірки в консолі браузера

        // Зберігаємо дані глобально для використання між функціями
        window.allData = data;

        // Запускаємо рендеринг сторінки
        renderGrades(data);

    } catch (error) {
        console.error("КРИТИЧНА ПОМИЛКА завантаження журналу оцінок:", error);
        if (tabsList) {
            tabsList.innerHTML = `<div class="loading-text" style="color:red;">Помилка: ${error.message}. Перевірте консоль.</div>`;
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// КРОК 2: Рендеримо загальну статистику та список предметів
// ─────────────────────────────────────────────────────────────────────────────
function renderGrades(data) {
    // Загальна статистика тепер оновлюється динамічно залежно від фільтру
    window.updateGlobalStats = function() {
        let totalSum = 0;
        let totalCount = 0;
        let excellentCount = 0;

        Object.values(window.allData.Subjects).forEach(subj => {
            if (window.currentSubjectFilter === 'current' && !subj.IsCurrentGroup) {
                return;
            }
            
            if (subj.Lessons) {
                subj.Lessons.forEach(l => {
                    if (l.Grade !== null && l.Grade !== undefined) {
                        totalSum += l.Grade;
                        totalCount++;
                        if (l.Grade === 5) excellentCount++;
                    }
                });
            }
        });

        const gpaValueEl     = document.getElementById("gpa-value");
        const totalCountEl   = document.getElementById("total-grades-count");
        const excellentEl    = document.getElementById("excellent-count");

        if (gpaValueEl) gpaValueEl.textContent = totalCount > 0 ? (totalSum / totalCount).toFixed(2) : "0.00";
        if (totalCountEl) totalCountEl.textContent = totalCount;
        if (excellentEl) excellentEl.textContent = excellentCount;
    };

    // --- 2б. Ліва колонка: список предметів у вигляді табів ---
    const tabsList = document.getElementById("subjects-tabs-list");
    if (!tabsList) {
        console.error("Елемент #subjects-tabs-list не знайдено в DOM!");
        return;
    }

    // Очищуємо заглушку "Завантаження предметів..."
    tabsList.innerHTML = "";

    // Перевіряємо, чи прийшли предмети
    if (!data.Subjects || Object.keys(data.Subjects).length === 0) {
        tabsList.innerHTML = `<div class="loading-text">Немає зареєстрованих предметів.</div>`;
        const timeline = document.getElementById("lessons-timeline");
        if (timeline) timeline.innerHTML = `<div class="loading-text">Немає занять для відображення.</div>`;
        return;
    }

    // Перевіряємо наявність архівних предметів для відображення фільтру
    let hasArchive = false;
    for (const subj of Object.values(data.Subjects)) {
        if (!subj.IsCurrentGroup) {
            hasArchive = true;
            break;
        }
    }
    
    const filterContainer = document.getElementById('subject-group-filter');
    if (filterContainer) {
        // Замість select тепер flex-контейнер з кнопками, показуємо його як flex
        filterContainer.style.display = hasArchive ? 'flex' : 'none';
    }

    // Глобальний стан фільтра
    window.currentSubjectFilter = 'current';

    window.setSubjectFilter = function(val) {
        window.currentSubjectFilter = val;
        
        // Оновлюємо стилі кнопок
        const btnCurrent = document.getElementById('btn-filter-current');
        const btnAll = document.getElementById('btn-filter-all');
        
        if (btnCurrent && btnAll) {
            if (val === 'current') {
                btnCurrent.style.background = 'var(--clr-indigo)';
                btnCurrent.style.color = 'white';
                btnCurrent.style.boxShadow = '0 2px 4px rgba(0,0,0,0.1)';
                
                btnAll.style.background = 'transparent';
                btnAll.style.color = '#64748b';
                btnAll.style.boxShadow = 'none';
            } else {
                btnAll.style.background = 'var(--clr-indigo)';
                btnAll.style.color = 'white';
                btnAll.style.boxShadow = '0 2px 4px rgba(0,0,0,0.1)';
                
                btnCurrent.style.background = 'transparent';
                btnCurrent.style.color = '#64748b';
                btnCurrent.style.boxShadow = 'none';
            }
        }
        
        window.renderSubjectsList();
    };

    window.renderSubjectsList = function() {
        tabsList.innerHTML = "";
        const filterVal = window.currentSubjectFilter;
        const urlParams = new URLSearchParams(window.location.search);
        const targetSubject = urlParams.get('subject');

        let initialSubject = null;
        let anyAdded = false;

        Object.keys(data.Subjects).forEach((subjectName, index) => {
            const subjData  = data.Subjects[subjectName];
            
            // Застосовуємо фільтр
            if (filterVal === 'current' && !subjData.IsCurrentGroup) {
                return; // Пропускаємо архівні предмети
            }

            const avgText   = (subjData.SubjectAverage || 0).toFixed(2);
            const tabBtn = document.createElement("button");
            tabBtn.className = "subject-tab";
            tabBtn.setAttribute("data-subject", subjectName);
            
            // Якщо предмет архівний, додаємо маленьку позначку
            const archiveBadge = !subjData.IsCurrentGroup ? '<span style="font-size: 0.65rem; background: #e2e8f0; color: #4a5568; padding: 2px 5px; border-radius: 4px; margin-left: 5px; white-space: nowrap;">Минулі</span>' : '';
            tabBtn.innerHTML = `<span style="display:flex; align-items:center; gap:5px; text-align:left;">${subjectName}${archiveBadge}</span><span class="tab-badge">${avgText}</span>`;

            // Визначаємо перший предмет для авто-вибору
            if (!initialSubject && (!window.activeSubject || !data.Subjects[window.activeSubject] || (filterVal === 'current' && !data.Subjects[window.activeSubject].IsCurrentGroup))) {
                if (targetSubject && data.Subjects[targetSubject] && (filterVal === 'all' || data.Subjects[targetSubject].IsCurrentGroup)) {
                    initialSubject = targetSubject;
                } else {
                    initialSubject = subjectName;
                }
            } else if (!initialSubject && window.activeSubject && data.Subjects[window.activeSubject] && (filterVal === 'all' || data.Subjects[window.activeSubject].IsCurrentGroup)) {
                initialSubject = window.activeSubject;
            }

            if (subjectName === initialSubject) {
                window.activeSubject = subjectName;
                tabBtn.classList.add("active");
            }

            tabBtn.addEventListener("click", () => switchSubject(subjectName));
            tabsList.appendChild(tabBtn);
            anyAdded = true;
        });

        if (!anyAdded) {
            tabsList.innerHTML = `<div class="loading-text" style="text-align:center; padding: 20px;">Немає предметів у цій категорії.</div>`;
        }

        if (window.activeSubject && anyAdded) {
            renderSubjectDetails(window.activeSubject);
        } else {
            const timeline = document.getElementById("lessons-timeline");
            if (timeline) timeline.innerHTML = `<div class="loading-text" style="text-align:center; padding: 40px;">Оберіть предмет зі списку ліворуч для перегляду інформації.</div>`;
            
            // Очищуємо картки статистики якщо предметів немає
            ["sub-stat-name", "sub-stat-avg", "sub-stat-max", "sub-stat-min"].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.textContent = "—";
            });
        }
        
        window.updateGlobalStats();
    };

    // Викликаємо рендеринг списку
    window.renderSubjectsList();
}

// ─────────────────────────────────────────────────────────────────────────────
// КРОК 3: Перемикання активного предмета
// ─────────────────────────────────────────────────────────────────────────────
function switchSubject(subjectName) {
    // Якщо клікнули вже активний таб — нічого не робимо
    if (window.activeSubject === subjectName) return;
    window.activeSubject = subjectName;

    // Оновлюємо CSS-клас "active" на табах у лівій колонці
    document.querySelectorAll(".subject-tab").forEach(tab => {
        tab.classList.toggle("active", tab.getAttribute("data-subject") === subjectName);
    });

    // Оновлюємо праву колонку деталями обраного предмета
    renderSubjectDetails(subjectName);
}

// ─────────────────────────────────────────────────────────────────────────────
// КРОК 4: Рендеримо картки-статистику та список занять для обраного предмета
// ─────────────────────────────────────────────────────────────────────────────
function renderSubjectDetails(subjectName) {
    // Захист від відсутніх даних
    if (!window.allData || !window.allData.Subjects[subjectName]) {
        console.warn("Дані для предмета не знайдено:", subjectName);
        return;
    }

    const subjData = window.allData.Subjects[subjectName];

    // --- 4а. Оновлюємо 4 картки-статистики у правій колонці ---
    const nameEl = document.getElementById("sub-stat-name");
    const avgEl  = document.getElementById("sub-stat-avg");
    const maxEl  = document.getElementById("sub-stat-max");
    const minEl  = document.getElementById("sub-stat-min");

    if (nameEl) nameEl.textContent = subjectName;
    if (avgEl)  avgEl.textContent  = (subjData.SubjectAverage || 0).toFixed(2);
    if (maxEl)  maxEl.textContent  = subjData.MaxGrade !== null && subjData.MaxGrade !== undefined ? subjData.MaxGrade : "—";
    if (minEl)  minEl.textContent  = subjData.MinGrade !== null && subjData.MinGrade !== undefined ? subjData.MinGrade : "—";

    // --- 4б. Будуємо таймлайн занять (список дат з оцінками та ДЗ) ---
    const timeline = document.getElementById("lessons-timeline");
    if (!timeline) {
        console.error("Елемент #lessons-timeline не знайдено в DOM!");
        return;
    }

    timeline.innerHTML = "";

    const lessons = [...(subjData.Lessons || [])].sort((a, b) => b.Date.localeCompare(a.Date));

    if (lessons.length === 0) {
        timeline.innerHTML = `<div class="loading-text">За цим предметом заняття відсутні.</div>`;
        return;
    }

    // Перебираємо заняття (вони вже відсортовані по даті з бекенду)
    lessons.forEach(lesson => {
        const item = document.createElement("div");
        item.className = "timeline-item";

        // Форматуємо дату з YYYY-MM-DD → DD.MM.YYYY для відображення
        let displayDate = lesson.Date || "Невідома дата";
        if (displayDate.includes("-")) {
            displayDate = displayDate.split("-").reverse().join(".");
        }

        // Визначаємо блок оцінки: якщо є — показуємо бейдж, якщо немає — прочерк
        const hasGrade = lesson.Grade !== null && lesson.Grade !== undefined;
        const gradeBadge = hasGrade
            ? `<span class="grade-badge grade-${lesson.Grade}" title="Оцінка: ${lesson.Grade}">${lesson.Grade}</span>`
            : `<span class="grade-badge" style="background:#e2e8f0;color:#4a5568;border:1px solid #cbd5e0;" title="Оцінка відсутня">—</span>`;
        const lessonTypeLabel = hasGrade ? "Заняття з оцінкою" : "Заняття (без оцінки)";

        // Визначаємо блок домашнього завдання
        const hwText = (lesson.Homework && typeof lesson.Homework === "string") ? lesson.Homework.trim() : "";
        let homeworkHtml = "";
        if (hwText) {
            homeworkHtml = `
                <p class="homework-text">${hwText}</p>
                <div class="hw-card-footer">
                    <span>✍️ Автор: <strong class="hw-teacher-name">${lesson.TeacherName || "Невідомий викладач"}</strong></span>
                </div>
            `;
        } else {
            homeworkHtml = `<p class="homework-text no-homework">Домашнє завдання не призначено або відсутнє.</p>`;
        }

        item.id = `lesson-${lesson.Date}`;
        item.innerHTML = `
            <div class="timeline-date">${displayDate}</div>
            <div class="timeline-content">
                <div class="timeline-header">
                    ${gradeBadge}
                    <span class="lesson-type">${lessonTypeLabel}</span>
                </div>
                <div class="homework-box">
                    <span class="homework-label">Домашнє завдання (ДЗ):</span>
                    ${homeworkHtml}
                </div>
            </div>
        `;

        timeline.appendChild(item);
    });

    // Scroll to specific date if present in URL
    const urlParams = new URLSearchParams(window.location.search);
    const targetDate = urlParams.get('date');
    if (targetDate) {
        setTimeout(() => {
            const targetEl = document.getElementById(`lesson-${targetDate}`);
            if (targetEl) {
                targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                targetEl.style.boxShadow = '0 0 10px rgba(56, 161, 105, 0.5)';
                targetEl.style.transition = 'box-shadow 0.5s';
                setTimeout(() => { targetEl.style.boxShadow = ''; }, 3000);
            }
        }, 100);
    }
}
