// -*- coding: utf-8 -*-
// schedule.js
// Клієнтський скрипт для отримання розкладу занять та формування сітки розкладу.
// Усі коментарі написані українською мовою.

document.addEventListener("DOMContentLoaded", () => {
    // Ініціюємо отримання розкладу
    loadWeeklySchedule();
});

/**
 * Відображає тимчасові скелетони завантаження (Skeleton Loading).
 */
function renderSkeletons() {
    const container = document.getElementById("schedule-days-container");
    if (!container) return;

    container.innerHTML = "";

    // Генеруємо 3 скелетон-картки завантаження
    for (let i = 0; i < 3; i++) {
        const skeletonCard = document.createElement("div");
        skeletonCard.className = "schedule-day-card skeleton";
        
        skeletonCard.innerHTML = `
            <div class="day-header">Завантаження</div>
            <div class="pairs-container">
                <div class="skeleton-item"></div>
                <div class="skeleton-item"></div>
                <div class="skeleton-item"></div>
            </div>
        `;
        container.appendChild(skeletonCard);
    }
}

/**
 * Отримує розклад з API та викликає рендеринг.
 */
async function loadWeeklySchedule() {
    // Показуємо скелетон під час завантаження
    renderSkeletons();

    try {
        const response = await fetch("/api/schedule/current");
        if (!response.ok) {
            throw new Error("Не вдалося завантажити розклад занять");
        }
        const scheduleData = await response.json();
        
        // Невелика штучна затримка для демонстрації Skeleton Loading
        await new Promise(resolve => setTimeout(resolve, 600));
        
        renderWeeklySchedule(scheduleData);

    } catch (error) {
        console.error("Помилка завантаження розкладу:", error);
        const container = document.getElementById("schedule-days-container");
        if (container) {
            container.innerHTML = `<p class="loading-text text-danger">Не вдалося завантажити розклад. Перевірте з'єднання з сервером.</p>`;
        }
    }
}

/**
 * Рендерить розклад по днях тижня у вигляді компактної сітки (Grid Layout).
 */
function renderWeeklySchedule(schedule) {
    const container = document.getElementById("schedule-days-container");
    if (!container) return;

    container.innerHTML = "";

    // Словник назв днів
    const daysOfWeekNames = {
        1: "Понеділок",
        2: "Вівторок",
        3: "Середа",
        4: "Четвер",
        5: "П'ятниця"
    };

    const romanNumerals = {
        1: "I", 2: "II", 3: "III", 4: "IV", 5: "V", 6: "VI"
    };

    // Отримуємо поточний день тижня (1 = Понеділок, ..., 7 = Неділя)
    let currentDayIndex = new Date().getDay();
    if (currentDayIndex === 0) {
        currentDayIndex = 7;
    }

    // Генеруємо картки для кожного робочого дня (Понеділок - П'ятниця)
    for (let day = 1; day <= 5; day++) {
        const dayCard = document.createElement("div");
        dayCard.className = "schedule-day-card";
        
        // Виділяємо сьогоднішній день
        if (day === currentDayIndex) {
            dayCard.classList.add("today");
            dayCard.classList.add("active-day");
        }

        // Шапка дня тижня
        const dayHeader = document.createElement("div");
        dayHeader.className = "day-header";
        dayHeader.textContent = daysOfWeekNames[day];
        dayCard.appendChild(dayHeader);

        // Контейнер для занять (пар)
        const pairsContainer = document.createElement("div");
        pairsContainer.className = "pairs-container";

        // Фільтруємо заняття для конкретного дня (використовуючи PascalCase)
        const dayLessons = schedule.filter(item => item.DayOfWeek === day);

        if (dayLessons.length === 0) {
            // Красивий Empty State
            const emptyDay = document.createElement("div");
            emptyDay.className = "empty-day styled-empty";
            
            // Різні емодзі для різних днів без пар
            if (day === 3) { // Середа — вікно за замовчуванням
                emptyDay.innerHTML = `<span>🚪 Вікно (вільний день)</span><small style="font-size:0.75rem; color:var(--clr-grey); font-weight:normal;">Немає запланованих занять</small>`;
            } else {
                emptyDay.innerHTML = `<span>🎉 Сьогодні пар немає</span><small style="font-size:0.75rem; color:var(--clr-grey); font-weight:normal;">Гарного відпочинку!</small>`;
            }
            pairsContainer.appendChild(emptyDay);
        } else {
            // Знайдемо унікальні номери пар для цього дня
            const pairNumbers = [...new Set(dayLessons.map(l => l.LessonNumber))].sort((a, b) => a - b);
            
            pairNumbers.forEach(p => {
                const lessonsForPair = dayLessons.filter(item => item.LessonNumber === p);
                
                lessonsForPair.forEach(lesson => {
                    const pairItem = document.createElement("div");
                    pairItem.className = "pair-item";
                    
                    const pairNumStr = romanNumerals[p] || p;
                    const roomStr = lesson.Room ? ` | ауд. ${lesson.Room}` : "";
                    
                    pairItem.innerHTML = `
                        <div class="pair-number">${pairNumStr}.</div>
                        <div class="pair-info">
                            <strong class="pair-subject">${lesson.SubjectName}</strong><br>
                            <small class="pair-details">${lesson.TeacherName}${roomStr}</small>
                        </div>
                    `;
                    pairsContainer.appendChild(pairItem);
                });
            });
        }

        dayCard.appendChild(pairsContainer);
        container.appendChild(dayCard);
    }
}
