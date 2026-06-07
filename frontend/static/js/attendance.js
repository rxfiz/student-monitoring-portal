// -*- coding: utf-8 -*-
// attendance.js
// Клієнтський скрипт сторінки відвідуваності.
// Відповідає за: фільтрацію за датами, побудову графіка Chart.js та оновлення статистичних карток.
// Усі коментарі написані українською мовою.

// ============================================================
// ГЛОБАЛЬНИЙ СТАН
// ============================================================

/** Екземпляр графіка Chart.js — зберігається для можливості перебудови */
let attendanceChartInstance = null;

/** Сьогоднішня дата без часу (для початкового фільтра) */
const TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);

// ============================================================
// ІНІЦІАЛІЗАЦІЯ — викликається після завантаження DOM
// ============================================================

document.addEventListener("DOMContentLoaded", () => {
    initChartFilters();      // Підключаємо обробники кнопок і полів дат
    triggerDefaultFilter();  // Одразу завантажуємо дані за останній місяць
});

// ============================================================
// 1. ЛОГІКА ФІЛЬТРІВ ДАТИ
// ============================================================

/**
 * Підключає обробники подій до всіх елементів панелі фільтрів.
 */
function initChartFilters() {
    const btnMonth    = document.getElementById("btn-filter-month");
    const btnSemester = document.getElementById("btn-filter-semester");
    const btnShow     = document.getElementById("btn-filter-show");
    const inputStart  = document.getElementById("filter-start-date");
    const inputEnd    = document.getElementById("filter-end-date");

    // Кнопка «За місяць» — останні 30 днів
    btnMonth.addEventListener("click", () => {
        setActiveFilterBtn(btnMonth);
        const end   = new Date(TODAY);
        const start = new Date(TODAY);
        start.setDate(TODAY.getDate() - 30);
        syncDateInputs(start, end);
        fetchAndRenderAll(start, end);
    });

    // Кнопка «З навчального року» — з 1 вересня
    btnSemester.addEventListener("click", () => {
        setActiveFilterBtn(btnSemester);
        const end   = new Date(TODAY);
        const start = new Date(TODAY);
        if (TODAY.getMonth() < 8) { 
            // Якщо з січня по серпень, рік почався торік
            start.setFullYear(TODAY.getFullYear() - 1, 8, 1); 
        } else { 
            // Якщо з вересня по грудень, рік почався цього року
            start.setFullYear(TODAY.getFullYear(), 8, 1); 
        }
        syncDateInputs(start, end);
        fetchAndRenderAll(start, end);
    });

    // Кнопка «Показати» — кастомний діапазон з полів вводу
    btnShow.addEventListener("click", () => {
        // Знімаємо активність з кнопок швидкого вибору
        btnMonth.classList.remove("active");
        btnSemester.classList.remove("active");

        const startStr = inputStart.value;
        const endStr   = inputEnd.value;

        if (!startStr || !endStr) {
            alert("Будь ласка, оберіть обидві дати фільтрації.");
            return;
        }

        const start = new Date(startStr);
        const end   = new Date(endStr);

        if (start > end) {
            alert("Початкова дата не може бути пізнішою за кінцеву.");
            return;
        }

        fetchAndRenderAll(start, end);
    });
}

/**
 * Встановлює клас .active на активну кнопку фільтра та прибирає з решти.
 * @param {HTMLElement} activeBtn - кнопка, яку треба виділити
 */
function setActiveFilterBtn(activeBtn) {
    document.getElementById("btn-filter-month").classList.remove("active");
    document.getElementById("btn-filter-semester").classList.remove("active");
    activeBtn.classList.add("active");
}

/**
 * Синхронізує значення полів вводу дат із об'єктами Date.
 * @param {Date} startDate - початкова дата
 * @param {Date} endDate   - кінцева дата
 */
function syncDateInputs(startDate, endDate) {
    document.getElementById("filter-start-date").value = formatISODate(startDate);
    document.getElementById("filter-end-date").value   = formatISODate(endDate);
}

/**
 * Ініціалізує сторінку з фільтром за навчальний рік (з 1 вересня).
 */
function triggerDefaultFilter() {
    const end   = new Date(TODAY);
    const start = new Date(TODAY);
    
    if (TODAY.getMonth() < 8) { 
        start.setFullYear(TODAY.getFullYear() - 1, 8, 1); 
    } else { 
        start.setFullYear(TODAY.getFullYear(), 8, 1); 
    }

    syncDateInputs(start, end);
    fetchAndRenderAll(start, end);
}

// ============================================================
// 2. ОТРИМАННЯ ДАНИХ ТА РЕНДЕРИНГ
// ============================================================

/**
 * Основна функція: отримує дані про відвідуваність від FastAPI за обраний
 * діапазон та одночасно оновлює графік і статистичні картки.
 *
 * @param {Date} startDate - початкова дата діапазону
 * @param {Date} endDate   - кінцева дата діапазону
 */
async function fetchAndRenderAll(startDate, endDate) {
    const startStr = formatISODate(startDate);
    const endStr   = formatISODate(endDate);

    let attendanceData = [];
    const isLocalFile = window.location.protocol === "file:";

    if (isLocalFile) {
        // Офлайн-режим: фільтруємо локальні тестові дані
        attendanceData = getOfflineFallback().filter(item => {
            const d = parseDateStr(item.Date);
            return d >= startDate && d <= endDate;
        });
    } else {
        try {
            // Запит до FastAPI з параметрами фільтрації
            const url = `/api/attendance/current?start_date=${startStr}&end_date=${endStr}`;
            const response = await fetch(url);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            attendanceData = await response.json();
        } catch (err) {
            console.error("Помилка завантаження даних відвідуваності:", err);
            // Якщо сервер недоступний — показуємо офлайн-дані
            attendanceData = getOfflineFallback().filter(item => {
                const d = parseDateStr(item.Date);
                return d >= startDate && d <= endDate;
            });
        }
    }

    // Оновлюємо картки статистики (ліва картка)
    updateStatsCards(startDate, endDate, attendanceData);

    // Будуємо або перебудовуємо графік (нижня картка)
    buildAttendanceChart(startDate, endDate, attendanceData);
}

// ============================================================
// 3. ОНОВЛЕННЯ СТАТИСТИЧНИХ КАРТОК
// ============================================================

/**
 * Перераховує та записує у DOM нові значення трьох статистичних елементів:
 * — відсоток присутності
 * — кількість поважних пропусків ("п")
 * — кількість неповажних пропусків ("н")
 *
 * @param {Date}  startDate      - початок обраного діапазону
 * @param {Date}  endDate        - кінець обраного діапазону
 * @param {Array} attendanceData - масив записів пропусків від API
 */
function updateStatsCards(startDate, endDate, attendanceData) {
    // Отримуємо всі робочі дні (Пн–Пт) у вибраному діапазоні
    const workdays      = getWorkdaysInRange(startDate, endDate);
    const totalWorkdays = workdays.length;

    // Підраховуємо кожен тип пропуску
    const excusedCount   = attendanceData.filter(item => item.Status === "п").length;
    const unexcusedCount = attendanceData.filter(item => item.Status === "н").length;
    const totalAbsences  = excusedCount + unexcusedCount;

    // Відсоток присутності = (робочі дні без пропусків) / всього робочих днів × 100
    const presencePct = totalWorkdays > 0
        ? Math.max(0, Math.round(((totalWorkdays - totalAbsences) / totalWorkdays) * 100))
        : 100;

    // Оновлюємо заголовок картки статистики з діапазоном дат
    const titleEl = document.getElementById("stats-card-title");
    if (titleEl) {
        const fmt = d => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;
        titleEl.textContent = `Статистика: ${fmt(startDate)} — ${fmt(endDate)}.${endDate.getFullYear()}`;
    }

    // Записуємо числа в DOM
    const presenceEl   = document.getElementById("presence-rate");
    const totalAbsEl   = document.getElementById("total-absences");
    const excusedEl    = document.getElementById("excused-absences");
    const unexcusedEl  = document.getElementById("unexcused-absences");

    if (presenceEl) {
        presenceEl.textContent = `${presencePct}%`;
        // Колір залежить від рівня відвідуваності
        presenceEl.style.color =
            presencePct >= 75 ? "var(--clr-blue)" :
            presencePct >= 50 ? "#d97706" :
                                "#dc2626";
    }
    if (totalAbsEl)  totalAbsEl.textContent  = totalAbsences;
    if (excusedEl)   excusedEl.textContent   = excusedCount;
    if (unexcusedEl) unexcusedEl.textContent = unexcusedCount;
}

// ============================================================
// 4. ПОБУДОВА ГРАФІКА CHART.JS
// ============================================================

/**
 * Будує або перебудовує лінійний графік відвідуваності на основі
 * відфільтрованих даних за обраний діапазон.
 *
 * @param {Date}  startDate      - початок діапазону
 * @param {Date}  endDate        - кінець діапазону
 * @param {Array} attendanceData - масив записів пропусків
 */
function buildAttendanceChart(startDate, endDate, attendanceData) {
    const canvas = document.getElementById("attendance-chart");
    if (!canvas) return;

    // Отримуємо всі робочі дні у вибраному діапазоні
    const workdays = getWorkdaysInRange(startDate, endDate);

    // Мітки осі X: "DD.MM"
    const labels = workdays.map(d => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}`);

    // Значення Y: 100% якщо присутній, 0% якщо є будь-який пропуск у цей день
    const dataValues = workdays.map(d => {
        const fmtLocal = formatDate(d);
        const fmtISO = formatISODate(d);
        const hasAbsence = attendanceData.some(item => 
            item.Date === fmtLocal || item.Date === fmtISO || item.Date.startsWith(fmtISO)
        );
        return hasAbsence ? 0 : 100;
    });

    // Знищуємо попередній екземпляр графіка перед повторною ініціалізацією
    if (attendanceChartInstance) {
        attendanceChartInstance.destroy();
    }

    const ctx          = canvas.getContext("2d");
    const canvasHeight = canvas.clientHeight || 260;

    // Градієнт для заповнення площі під лінією
    const gradient = ctx.createLinearGradient(0, 0, 0, canvasHeight);
    gradient.addColorStop(0, "rgba(12, 131, 196, 0.28)");
    gradient.addColorStop(1, "rgba(12, 131, 196, 0.00)");

    attendanceChartInstance = new Chart(ctx, {
        type: "line",
        data: {
            labels: labels,
            datasets: [{
                label: "Присутність",
                data: dataValues,
                borderColor: "#0c83c4",
                borderWidth: 3.5,
                backgroundColor: gradient,
                fill: true,
                tension: 0.35,              // Плавна лінія через криві Безьє
                pointBackgroundColor: "#ffffff",
                pointBorderColor: "#0c83c4",
                pointBorderWidth: 2.5,
                pointRadius: 4.5,
                pointHoverRadius: 6.5,
                pointHoverBackgroundColor: "#0c83c4",
                pointHoverBorderColor: "#ffffff"
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: {
                // Відступ зверху щоб лінія 100% не зливалась з краєм полотна
                padding: { top: 20, right: 8, bottom: 0, left: 0 }
            },
            plugins: {
                legend: {
                    display: false  // Легенда прихована (один датасет)
                },
                zoom: {
                    pan: {
                        enabled: true,
                        mode: 'x',
                        modifierKey: 'ctrl',
                    },
                    zoom: {
                        wheel: {
                            enabled: true,
                        },
                        pinch: {
                            enabled: true
                        },
                        mode: 'x',
                    }
                },
                tooltip: {
                    backgroundColor: "rgba(33, 24, 125, 0.92)",
                    titleColor: "#ffffff",
                    bodyColor: "#ffffff",
                    cornerRadius: 10,
                    padding: 12,
                    titleFont: { family: "Outfit", weight: "bold", size: 13 },
                    bodyFont:  { family: "Outfit", size: 12 },
                    callbacks: {
                        // Відображаємо повну дату у заголовку підказки
                        title: function(ctx) {
                            const i = ctx[0].dataIndex;
                            const d = workdays[i];
                            const months = [
                                "січня", "лютого", "березня", "квітня", "травня", "червня",
                                "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"
                            ];
                            return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()} р.`;
                        },
                        // Відображаємо статус у тілі підказки
                        label: function(ctx) {
                            return ctx.raw === 100
                                ? "  ✓ Присутній (100%)"
                                : "  ✗ Пропуск заняття (0%)";
                        }
                    }
                }
            },
            scales: {
                y: {
                    min: 0,
                    // suggestedMax замість max: дає відступ зверху
                    suggestedMax: 115,
                    ticks: {
                        stepSize: 25,
                        callback: value => value > 100 ? null : value + "%",
                        font:  { family: "Outfit", size: 11, weight: "500" },
                        color: "#7a829a"
                    },
                    grid: { color: "rgba(12, 131, 196, 0.08)" }
                },
                x: {
                    ticks: {
                        font:          { family: "Outfit", size: 11, weight: "500" },
                        color:         "#7a829a",
                        maxTicksLimit: 14  // Обмежуємо мітки щоб не зливались
                    },
                    grid: { display: false }
                }
            }
        }
    });
}

// ============================================================
// 5. ДОПОМІЖНІ ФУНКЦІЇ
// ============================================================

/**
 * Генерує масив усіх робочих днів (Пн–Пт) у заданому діапазоні.
 * @param {Date} startDate
 * @param {Date} endDate
 * @returns {Date[]}
 */
function getWorkdaysInRange(startDate, endDate) {
    const days  = [];
    const curr  = new Date(startDate);
    const limit = 366; // Захист від нескінченного циклу
    let count   = 0;

    while (curr <= endDate && count < limit) {
        const dow = curr.getDay();
        if (dow !== 0 && dow !== 6) { // 0 — неділя, 6 — субота
            days.push(new Date(curr));
        }
        curr.setDate(curr.getDate() + 1);
        count++;
    }
    return days;
}

/**
 * Конвертує рядок "DD.MM.YYYY" у об'єкт Date.
 * @param {string} str
 * @returns {Date}
 */
function parseDateStr(str) {
    const [d, m, y] = str.split(".").map(Number);
    return new Date(y, m - 1, d);
}

/**
 * Форматує об'єкт Date у рядок "DD.MM.YYYY".
 * @param {Date} dateObj
 * @returns {string}
 */
function formatDate(dateObj) {
    return `${pad(dateObj.getDate())}.${pad(dateObj.getMonth() + 1)}.${dateObj.getFullYear()}`;
}

/**
 * Форматує об'єкт Date у рядок ISO "YYYY-MM-DD" для API-запиту.
 * @param {Date} dateObj
 * @returns {string}
 */
function formatISODate(dateObj) {
    return `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}`;
}

/**
 * Доповнює число до двох цифр нулем ліворуч.
 * @param {number} n
 * @returns {string}
 */
function pad(n) {
    return String(n).padStart(2, "0");
}

/**
 * Офлайн-дані для тестування без підключення до сервера.
 * Повертає масив записів пропусків з відносними датами.
 * @returns {Array}
 */
function getOfflineFallback() {
    const makeDate = daysAgo => {
        const d = new Date(TODAY);
        d.setDate(TODAY.getDate() - daysAgo);
        return formatDate(d);
    };
    return [
        { id: 1, Subject: "Захист інформації в КСМ",              Date: makeDate(0),  Status: "н" },
        { id: 2, Subject: "Системне програмування",                Date: makeDate(1),  Status: "н" },
        { id: 3, Subject: "Комп'ютерна схемотехніка",              Date: makeDate(2),  Status: "п" },
        { id: 4, Subject: "Надійність, діагностика та експ. КСМ",  Date: makeDate(5),  Status: "н" },
        { id: 5, Subject: "Адміністратування КСМ",                 Date: makeDate(7),  Status: "н" },
        { id: 6, Subject: "Основи менеджменту та маркетингу",      Date: makeDate(8),  Status: "п" },
        { id: 7, Subject: "Системне програмування",                Date: makeDate(9),  Status: "н" },
        { id: 8, Subject: "Комп'ютерна схемотехніка",              Date: makeDate(12), Status: "п" },
        { id: 9, Subject: "Захист інформації в КСМ",               Date: makeDate(14), Status: "н" },
        { id: 10, Subject: "Адміністратування КСМ",                Date: makeDate(16), Status: "п" },
        { id: 11, Subject: "Надійність, діагностика та експ. КСМ", Date: makeDate(19), Status: "н" },
        { id: 12, Subject: "Основи менеджменту та маркетингу",     Date: makeDate(21), Status: "н" },
    ];
}
