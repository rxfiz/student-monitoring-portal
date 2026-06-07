// -*- coding: utf-8 -*-
// main.js
// Загальний клієнтський скрипт для обробки навігації та отримання профілю студента.
// Усі коментарі написані українською мовою.

document.addEventListener("DOMContentLoaded", () => {
    // Визначення активного пункту меню на основі поточної URL-адреси
    highlightActiveNavigation();

    // Отримання загальної інформації про студента
    fetchStudentProfile();

    // Ініціалізація системи сповіщень
    setupNotifications();
});

/**
 * Функція для підсвічування активного пункту меню.
 */
function highlightActiveNavigation() {
    const path = window.location.pathname;
    const pageName = path.split("/").pop() || "home.html";

    const navLinks = document.querySelectorAll(".nav-item");
    navLinks.forEach(link => {
        const href = link.getAttribute("href");
        if (href === pageName || (pageName === "" && href === "home.html")) {
            link.classList.add("active");
        } else {
            link.classList.remove("active");
        }
    });
}

/**
 * Отримує дані студента з сервера та ініціалізує випадаюче меню.
 */
async function fetchStudentProfile() {
    const isLocalFile = window.location.protocol === "file:";

    try {
        const response = await fetch("/api/student/current");
        
        if (response.status === 401) {
            // Користувач не авторизований — перенаправляємо на сторінку входу
            if (!isLocalFile) {
                window.location.href = "login.html";
                return;
            }
        }

        if (!response.ok) {
            throw new Error("Не вдалося завантажити дані профілю з API");
        }
        
        const data = await response.json();
        
        // Зберігаємо дані в сесії для швидкого доступу
        sessionStorage.setItem("studentData", JSON.stringify(data));
        
        // Оновлюємо ім'я в інтерфейсі, якщо такі елементи є на сторінці
        const studentNameElement = document.getElementById("header-student-name");
        if (studentNameElement) {
            studentNameElement.textContent = data.FullName;
        }
        
        // Ініціалізація випадаючого меню профілю
        setupProfileDropdown(data);

        // Відправляємо подію іншим скриптам про готовність даних профілю
        const event = new CustomEvent("studentProfileLoaded", { detail: data });
        document.dispatchEvent(event);

    } catch (error) {
        console.error("Помилка бекенду профілю:", error);
        // Статичний fallbackData вилучено для відображення реальних даних з БД
    }
}

/**
 * Створює та налаштовує випадаюче меню профілю (Dropdown).
 */
function setupProfileDropdown(data) {
    const profileTrigger = document.getElementById("profile-trigger");
    if (!profileTrigger) return;

    // Створюємо контейнер-обгортку .profile-wrapper
    const wrapper = document.createElement("div");
    wrapper.className = "profile-wrapper";

    // Вставляємо обгортку в DOM перед тригером і переміщуємо тригер всередину
    profileTrigger.parentNode.insertBefore(wrapper, profileTrigger);
    wrapper.appendChild(profileTrigger);

    // Змінюємо підказку (title) аватара
    profileTrigger.setAttribute("title", "Мій профіль");

    // Визначаємо групу або роль для показу в меню
    const subtitleText = data.GroupName ? `Група: ${data.GroupName}` : "Персонал";

    // Створюємо елемент випадаючого меню
    const dropdown = document.createElement("div");
    dropdown.className = "profile-dropdown";
    dropdown.id = "profile-dropdown";
    dropdown.innerHTML = `
        <div class="dropdown-header">
            <div class="dropdown-student-name" title="${data.FullName}">${data.FullName}</div>
            <div class="dropdown-student-group">${subtitleText}</div>
        </div>
        <div class="dropdown-divider"></div>
        <button class="dropdown-item" id="dropdown-item-profile">
            <svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>
            <span>Мій профіль</span>
        </button>
        <button class="dropdown-item btn-logout" id="dropdown-item-logout">
            <svg viewBox="0 0 24 24"><path d="M13 3h-2v10h2V3zm4.78 1.58l-1.42 1.42C18.43 7.66 19 9.77 19 12c0 3.87-3.13 7-7 7s-7-3.13-7-7c0-2.23.57-4.34 1.64-6L5.22 4.58C3.84 6.48 3 8.84 3 11.5 3 16.75 7.25 21 12.5 21s9.5-4.25 9.5-9.5c0-2.66-.84-5.02-2.22-6.92z"/></svg>
            <span>Вийти</span>
        </button>
    `;
    wrapper.appendChild(dropdown);

    // Додаємо обробку подій кліку для тригера
    profileTrigger.addEventListener("click", (e) => {
        e.stopPropagation();
        dropdown.classList.toggle("show");
    });

    // Закриваємо випадаюче меню при кліку в будь-якому іншому місці сторінки
    document.addEventListener("click", () => {
        dropdown.classList.remove("show");
    });

    // Запобігаємо закриттю при кліку всередині самого меню
    dropdown.addEventListener("click", (e) => {
        e.stopPropagation();
    });

    // Обробники подій для кнопок меню
    const profileBtn = dropdown.querySelector("#dropdown-item-profile");
    if (profileBtn) {
        profileBtn.addEventListener("click", () => {
            dropdown.classList.remove("show");
            showStudentProfileModal(data);
        });
    }

    const logoutBtn = dropdown.querySelector("#dropdown-item-logout");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", () => {
            dropdown.classList.remove("show");
            logoutUser();
        });
    }
}

/**
 * Виконує вихід користувача з системи.
 */
async function logoutUser() {
    const isLocalFile = window.location.protocol === "file:";

    if (isLocalFile) {
        // Локальний режим (без бекенду): просто очищуємо та перенаправляємо
        sessionStorage.removeItem("loggedIn");
        sessionStorage.removeItem("studentData");
        window.location.href = "login.html";
        return;
    }

    try {
        const response = await fetch("/api/auth/logout", {
            method: "POST"
        });

        if (response.ok) {
            sessionStorage.removeItem("loggedIn");
            sessionStorage.removeItem("studentData");
            window.location.href = "login.html";
        } else {
            console.error("Не вдалося вийти з сесії на сервері");
            // Усе одно перенаправляємо для безпеки
            window.location.href = "login.html";
        }
    } catch (error) {
        console.error("Помилка під час виходу з системи:", error);
        window.location.href = "login.html";
    }
}

/**
 * Відображає модальне вікно з детальними даними профілю.
 */
function showStudentProfileModal(data) {
    // Видаляємо попереднє вікно, якщо воно залишилося
    const existingModal = document.getElementById("profile-details-modal-overlay");
    if (existingModal) {
        existingModal.remove();
    }

    // Створюємо оверлей
    const overlay = document.createElement("div");
    overlay.className = "profile-modal-overlay";
    overlay.id = "profile-details-modal-overlay";

    // Формуємо вміст модального вікна в залежності від типу користувача (студент чи персонал)
    const isStudent = !!data.GroupName;
    let gridContent = "";

    if (isStudent) {
        gridContent = `
            <div class="profile-modal-info-item">
                <span class="profile-modal-info-label">Залікова книжка / Логін</span>
                <span class="profile-modal-info-value">${data.Login}</span>
            </div>
            <div class="profile-modal-info-item">
                <span class="profile-modal-info-label">Група</span>
                <span class="profile-modal-info-value">${data.GroupName}</span>
            </div>
            <div class="profile-modal-info-item">
                <span class="profile-modal-info-label">Курс</span>
                <span class="profile-modal-info-value">${data.Course}-й курс</span>
            </div>
            <div class="profile-modal-info-item">
                <span class="profile-modal-info-label">Рік вступу</span>
                <span class="profile-modal-info-value">${data.AdmissionYear} рік</span>
            </div>
            <div class="profile-modal-info-item">
                <span class="profile-modal-info-label">Номер у журналі</span>
                <span class="profile-modal-info-value">№ ${data.JournalNumber}</span>
            </div>
            <div class="profile-modal-info-item" style="grid-column: span 2;">
                <span class="profile-modal-info-label">Спеціальність</span>
                <span class="profile-modal-info-value">${data.Specialization}</span>
            </div>
        `;
    } else {
        gridContent = `
            <div class="profile-modal-info-item">
                <span class="profile-modal-info-label">Логін</span>
                <span class="profile-modal-info-value">${data.Login}</span>
            </div>
            <div class="profile-modal-info-item">
                <span class="profile-modal-info-label">Роль у системі</span>
                <span class="profile-modal-info-value">${data.Role === "admin" ? "Адміністратор" : "Викладач"}</span>
            </div>
        `;
    }

    const roleName = isStudent ? "Студент заочного відділення" : (data.Role === "admin" ? "Адміністратор системи" : "Викладач коледжу");

    overlay.innerHTML = `
        <div class="profile-modal">
            <div class="profile-modal-header">
                <span class="profile-modal-title">Профіль користувача</span>
                <button class="profile-modal-close" id="modal-close-btn">&times;</button>
            </div>
            <div class="profile-modal-body">
                <div class="profile-modal-avatar-section">
                    <div class="profile-modal-avatar-circle">
                        <svg viewBox="0 0 24 24">
                            <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
                        </svg>
                    </div>
                    <div class="profile-modal-student-name">${data.FullName}</div>
                    <div class="profile-modal-student-role">${roleName}</div>
                </div>
                <div class="profile-modal-info-grid">
                    ${gridContent}
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);

    // Додаємо класи анімації з невеликою затримкою для плавного відображення
    setTimeout(() => {
        overlay.classList.add("show");
    }, 10);

    // Функція закриття модального вікна
    const closeModal = () => {
        overlay.classList.remove("show");
        setTimeout(() => {
            overlay.remove();
        }, 300);
    };

    // Обробники для закриття
    overlay.querySelector("#modal-close-btn").addEventListener("click", closeModal);
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) {
            closeModal();
        }
    });

    // Підтримка закриття по клавіші Escape
    const escapeHandler = (e) => {
        if (e.key === "Escape") {
            closeModal();
            document.removeEventListener("keydown", escapeHandler);
        }
    };
    document.addEventListener("keydown", escapeHandler);
}

// ----------------- СИСТЕМА СПОВІЩЕНЬ -----------------

function setupNotifications() {
    const notifTrigger = document.getElementById("notif-trigger");
    const notifDropdown = document.getElementById("notif-dropdown");
    const notifReadAll = document.getElementById("notif-read-all");

    if (!notifTrigger || !notifDropdown) return;

    // Toggle dropdown
    notifTrigger.addEventListener("click", (e) => {
        e.stopPropagation();
        notifDropdown.classList.toggle("show");
    });

    document.addEventListener("click", () => {
        notifDropdown.classList.remove("show");
    });

    notifDropdown.addEventListener("click", (e) => {
        e.stopPropagation();
    });

    if (notifReadAll) {
        notifReadAll.addEventListener("click", async () => {
            try {
                const response = await fetch("/api/student/notifications/read-all", { method: "POST" });
                if (response.ok) {
                    fetchNotificationsList(); // Refresh
                }
            } catch (e) {
                console.error("Помилка прочитання всіх сповіщень:", e);
            }
        });
    }

    // Initial fetch
    fetchNotificationsList();
    
    // Poll every 60 seconds
    setInterval(fetchNotificationsList, 60000);
}

async function fetchNotificationsList() {
    try {
        const response = await fetch("/api/student/notifications");
        if (!response.ok) return;
        const notifications = await response.json();
        
        renderNotifications(notifications);
    } catch (e) {
        console.error("Помилка завантаження сповіщень:", e);
    }
}

function renderNotifications(notifications) {
    const listContainer = document.getElementById("notif-list");
    const badge = document.getElementById("notif-badge");
    
    if (!listContainer || !badge) return;

    if (notifications.length === 0) {
        listContainer.innerHTML = '<div class="notif-empty">У вас немає нових сповіщень</div>';
        badge.style.display = 'none';
        return;
    }

    let unreadCount = 0;
    listContainer.innerHTML = "";

    notifications.forEach(notif => {
        if (!notif.is_read) unreadCount++;
        
        const item = document.createElement("div");
        item.className = `notif-item ${notif.is_read ? '' : 'unread'}`;
        const displayMsg = notif.message.replace(/ID:\d+/g, '').trim();
        const msgHtml = displayMsg ? `<div class="notif-msg">${displayMsg}</div>` : `<div class="notif-msg">Натисніть, щоб переглянути</div>`;
        
        item.innerHTML = `
            <div class="notif-title">${notif.title}</div>
            ${msgHtml}
            <span class="notif-time">${notif.created_at}</span>
            <span class="notif-delete" title="Видалити">&times;</span>
        `;
        
        const deleteBtn = item.querySelector('.notif-delete');
        deleteBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            try {
                const res = await fetch(`/api/student/notifications/${notif.id}`, { method: 'DELETE' });
                if (res.ok) {
                    item.remove();
                    if (!notif.is_read) updateUnreadBadge(-1);
                    if (listContainer.children.length === 0) {
                        listContainer.innerHTML = '<div class="notif-empty">У вас немає нових сповіщень</div>';
                    }
                }
            } catch (err) {
                console.error("Помилка видалення сповіщення:", err);
            }
        });

        item.addEventListener("click", async () => {
            if (!notif.is_read) {
                item.classList.remove("unread");
                updateUnreadBadge(-1);
                notif.is_read = true;
                try {
                    await fetch(`/api/student/notifications/${notif.id}/read`, { method: "POST" });
                } catch (e) {
                    console.error("Помилка прочитання сповіщення:", e);
                }
            }
            
            let nType = notif.type;
            if (!nType) {
                if (notif.title.includes('Оцінка')) nType = 'grade';
                else if (notif.title.includes('Пропуск')) nType = 'attendance';
                else if (notif.title.includes('Розклад')) nType = 'schedule';
            }

            if (nType === 'grade' || nType === 'homework') {
                let params = new URLSearchParams();
                const matchSubj = notif.message.match(/предмету '(.+)'(?: за | \(дата: )/);
                const matchDate = notif.message.match(/(?:за|дата:) ([\d-]+)/);
                if (matchSubj) params.append("subject", matchSubj[1]);
                if (matchDate) params.append("date", matchDate[1]);
                window.location.href = `grade.html?${params.toString()}`;
            } else if (nType === 'attendance') {
                window.location.href = `attendance.html`;
            } else if (nType === 'schedule' || notif.title.toLowerCase().includes('розклад')) {
                window.location.href = `schedule.html`;
            } else if (nType === 'news' || notif.title.toLowerCase().includes('новин')) {
                const matchId = notif.message.match(/ID:(\d+)/);
                if (matchId) {
                    window.location.href = `news.html?highlight=${matchId[1]}`;
                } else {
                    window.location.href = `news.html`;
                }
            }
        });
        
        listContainer.appendChild(item);
    });

    if (unreadCount > 0) {
        badge.textContent = unreadCount > 9 ? '9+' : unreadCount;
        badge.style.display = 'flex';
    } else {
        badge.style.display = 'none';
    }
}

function updateUnreadBadge(change) {
    const badge = document.getElementById("notif-badge");
    if (!badge) return;
    
    let current = parseInt(badge.textContent) || 0;
    current += change;
    
    if (current > 0) {
        badge.textContent = current > 9 ? '9+' : current;
        badge.style.display = 'flex';
    } else {
        badge.style.display = 'none';
    }
}
