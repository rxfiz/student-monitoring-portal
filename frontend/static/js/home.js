// -*- coding: utf-8 -*-
// home.js
// Клієнтський скрипт для обробки даних та оновлення інтерфейсу головної сторінки (Дашборду).
// Усі коментарі написані українською мовою.

document.addEventListener("DOMContentLoaded", () => {
    // 1. Спроба завантажити дані з сесії, якщо вони вже завантажені global-скриптом
    const cachedData = sessionStorage.getItem("studentData");
    if (cachedData) {
        updateWelcomeSection(JSON.parse(cachedData));
    }

    // Слухаємо подію завантаження профілю
    document.addEventListener("studentProfileLoaded", (e) => {
        updateWelcomeSection(e.detail);
    });

    // 2. Отримання та відображення метрик успішності (середній бал, мін/макс оцінки)
    loadGradesSummary();

    // 3. Отримання та відображення стрічки новин (коротка версія, перші 2-3 новини)
    loadNewsSummary();

    // 4. Отримання та відображення відвідуваності
    loadAttendanceSummary();

    // 5. Встановлення клік-подій на інтерактивні банери
    initBannerRedirects();
});

/**
 * Оновлює привітальний текст та групу студента.
 */
function updateWelcomeSection(student) {
    const welcomeName = document.getElementById("welcome-student-name");
    const welcomeGroup = document.getElementById("welcome-student-group");

    if (welcomeName) {
        welcomeName.textContent = student.FullName;
    }
    if (welcomeGroup) {
        welcomeGroup.textContent = `Група: ${student.GroupName}`;
    }
}

/**
 * Отримує оцінки з API та розраховує статистику (синхронізовано з grades.js).
 */
async function loadGradesSummary() {
    try {
        const response = await fetch("/api/grades/current");
        if (!response.ok) {
            throw new Error("Не вдалося завантажити дані оцінок");
        }
        const data = await response.json();

        const avgElement = document.getElementById("avg-grade");
        const maxElement = document.getElementById("max-grade");
        const minElement = document.getElementById("min-grade");

        if (!data || Object.keys(data).length === 0) {
            return;
        }

        // Знаходимо середній бал, мінімум та максимум ЛИШЕ для поточної групи (як поточні предмети)
        let totalSum = 0;
        let totalCount = 0;
        let overallMax = -Infinity;
        let overallMin = Infinity;
        let hasGrades = false;

        if (data.Subjects) {
            Object.values(data.Subjects).forEach(subj => {
                if (subj.IsCurrentGroup) {
                    if (subj.MaxGrade !== null && subj.MaxGrade !== undefined) {
                        overallMax = Math.max(overallMax, subj.MaxGrade);
                        hasGrades = true;
                    }
                    if (subj.MinGrade !== null && subj.MinGrade !== undefined) {
                        overallMin = Math.min(overallMin, subj.MinGrade);
                        hasGrades = true;
                    }
                    
                    if (subj.Lessons) {
                        subj.Lessons.forEach(l => {
                            if (l.Grade !== null && l.Grade !== undefined) {
                                totalSum += l.Grade;
                                totalCount++;
                            }
                        });
                    }
                }
            });
        }

        if (avgElement) {
            avgElement.textContent = totalCount > 0 ? (totalSum / totalCount).toFixed(2) : "0.00";
        }
        if (maxElement) maxElement.textContent = hasGrades ? overallMax : "-";
        if (minElement) minElement.textContent = hasGrades ? overallMin : "-";

    } catch (error) {
        console.error("Помилка завантаження статистики успішності:", error);
        // Залишаємо прочерки, ніяких фейкових даних
    }
}

/**
 * Отримує новини та відображає лише перші дві.
 */
async function loadNewsSummary() {
    try {
        const response = await fetch("/api/news");
        if (!response.ok) {
            throw new Error("Не вдалося завантажити стрічку новин");
        }
        const newsItems = await response.json();
        const newsContainer = document.getElementById("home-news-container");

        if (!newsContainer) return;
        newsContainer.innerHTML = "";

        // Відображаємо максимум 2 останні новини
        const latestNews = newsItems.slice(0, 2);

        if (latestNews.length === 0) {
            newsContainer.innerHTML = "<p class='loading-text'>Наразі оголошень немає.</p>";
            return;
        }

        latestNews.forEach(item => {
            const newsBlock = document.createElement("div");
            newsBlock.className = "news-item-short";
            newsBlock.innerHTML = `
                <h4>${item.Title}</h4>
                <span class="news-date-short">${item.PublishedDate}</span>
                <p class="news-excerpt">${item.Content}</p>
            `;
            newsContainer.appendChild(newsBlock);
        });

    } catch (error) {
        console.error("Помилка завантаження коротких новин:", error);
        const newsContainer = document.getElementById("home-news-container");
        if (newsContainer) {
            newsContainer.innerHTML = "<p class='loading-text' style='color:#dc2626;'>Помилка завантаження новин.</p>";
        }
    }
}

/**
 * Допоміжна функція: Форматує об'єкт Date у рядок ISO "YYYY-MM-DD"
 */
function formatISODate(dateObj) {
    const pad = n => String(n).padStart(2, "0");
    return `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}`;
}

/**
 * Допоміжна функція: Генерує масив усіх робочих днів (Пн-Пт) у діапазоні
 */
function getWorkdaysInRange(startDate, endDate) {
    const days  = [];
    const curr  = new Date(startDate);
    const limit = 366; 
    let count   = 0;

    while (curr <= endDate && count < limit) {
        const dow = curr.getDay();
        if (dow !== 0 && dow !== 6) { // 0 - неділя, 6 - субота
            days.push(new Date(curr));
        }
        curr.setDate(curr.getDate() + 1);
        count++;
    }
    return days;
}

/**
 * Розраховує та оновлює показник відвідуваності за поточний семестр (Overall).
 */
async function loadAttendanceSummary() {
    try {
        const TODAY = new Date();
        TODAY.setHours(0, 0, 0, 0);

        // Визначаємо початок навчального року (1 вересня)
        const start = new Date(TODAY);
        if (TODAY.getMonth() < 8) { 
            // Якщо зараз з січня по серпень, то навчальний рік почався минулого року
            start.setFullYear(TODAY.getFullYear() - 1, 8, 1); 
        } else { 
            // Якщо зараз з вересня по грудень, то навчальний рік почався цього року
            start.setFullYear(TODAY.getFullYear(), 8, 1); 
        }
        
        const end = new Date(TODAY);

        const startStr = formatISODate(start);
        const endStr = formatISODate(end);

        // Робимо запит за весь семестр
        const response = await fetch(`/api/attendance/current?start_date=${startStr}&end_date=${endStr}`);
        if (!response.ok) {
            throw new Error("Не вдалося завантажити дані відвідуваності");
        }
        const attendance = await response.json();

        // Загальна кількість занять (робочих днів) з початку семестру до сьогодні
        const workdays = getWorkdaysInRange(start, end);
        const totalClasses = workdays.length;

        // Кількість пропусків ("н" або "п") за весь семестр (поле з великої літери Status)
        const totalAbsents = attendance.filter(a => a.Status === "н" || a.Status === "п").length;

        // Загальний відсоток присутності
        const attendancePercent = totalClasses > 0 
            ? Math.max(0, Math.round(((totalClasses - totalAbsents) / totalClasses) * 100))
            : 100;

        // Оновлюємо текстові поля
        const percentText = document.getElementById("attendance-percentage");
        const totalAbsentsText = document.getElementById("total-absents");
        const totalClassesText = document.getElementById("total-classes");

        if (percentText) percentText.textContent = `${attendancePercent}%`;
        if (totalAbsentsText) totalAbsentsText.textContent = totalAbsents;
        if (totalClassesText) totalClassesText.textContent = totalClasses;

        // Оновлюємо круговий індикатор
        const attendanceCircle = document.getElementById("attendance-circle");
        if (attendanceCircle) {
            attendanceCircle.style.background = `conic-gradient(var(--clr-blue) ${attendancePercent}%, #e2e8f0 ${attendancePercent}%)`;
        }

    } catch (error) {
        console.error("Помилка завантаження статистики відвідуваності:", error);
        // Залишаємо прочерки, ніяких фейкових даних
    }
}

/**
 * Ініціалізує клік-події для банерів коледжу та бібліотеки.
 */
function initBannerRedirects() {
    const collegeBanner = document.getElementById("college-banner");
    if (collegeBanner) {
        collegeBanner.addEventListener("click", () => {
            window.open("https://sites.google.com/view/kkz", "_blank");
        });
    }

    const libraryBanner = document.getElementById("library-banner");
    if (libraryBanner) {
        libraryBanner.addEventListener("click", () => {
            window.open("https://sites.google.com/view/kkz-new-library/", "_blank");
        });
    }
}
