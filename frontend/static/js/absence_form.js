// -*- coding: utf-8 -*-
// absence_form.js
// Клієнтський скрипт сторінки форми пояснення пропуску.
// Відповідає за: лічильник символів, обробку файлу, валідацію та відображення успішного надсилання.
// Усі коментарі написані українською мовою.

document.addEventListener("DOMContentLoaded", () => {
    initCharCounter();    // Лічильник символів для textarea
    initFileDropZone();   // Кастомна зона завантаження файлу
    initFormSubmit();     // Обробка надсилання форми
    setTodayAsDefault();  // Встановлюємо сьогоднішню дату за замовчуванням
});

// ============================================================
// 1. ВСТАНОВЛЕННЯ ДАТИ ЗА ЗАМОВЧУВАННЯМ
// ============================================================

/**
 * Встановлює поле "Дата пропуску" на сьогоднішню дату при відкритті сторінки.
 */
function setTodayAsDefault() {
    const dateInput = document.getElementById("absence-date");
    if (!dateInput) return;

    const today = new Date();
    const yyyy  = today.getFullYear();
    const mm    = String(today.getMonth() + 1).padStart(2, "0");
    const dd    = String(today.getDate()).padStart(2, "0");

    dateInput.value = `${yyyy}-${mm}-${dd}`;
    // Забороняємо вибір дат у майбутньому (більше ніж 7 днів)
    const maxDate = new Date(today);
    maxDate.setDate(today.getDate() + 7);
    dateInput.max = `${maxDate.getFullYear()}-${String(maxDate.getMonth() + 1).padStart(2, "0")}-${String(maxDate.getDate()).padStart(2, "0")}`;
}

// ============================================================
// 2. ЛІЧИЛЬНИК СИМВОЛІВ ДЛЯ TEXTAREA
// ============================================================

/**
 * Підключає обробник подій до поля "Детальний опис".
 * Оновлює лічильник символів у реальному часі.
 */
function initCharCounter() {
    const textarea = document.getElementById("absence-description");
    const counter  = document.getElementById("desc-counter");
    if (!textarea || !counter) return;

    const maxLen = parseInt(textarea.getAttribute("maxlength"), 10) || 1000;

    textarea.addEventListener("input", () => {
        const currentLen = textarea.value.length;
        counter.textContent = `${currentLen} / ${maxLen}`;

        // Попереджаємо червоним кольором коли залишається мало символів
        counter.style.color = currentLen > maxLen * 0.9 ? "#e53e3e" : "var(--clr-grey)";
    });
}

// ============================================================
// 3. КАСТОМНА ЗОНА ЗАВАНТАЖЕННЯ ФАЙЛУ
// ============================================================

/**
 * Додає інтерактивність до зони drag-and-drop завантаження файлу:
 * — показує ім'я вибраного файлу
 * — змінює стиль зони після вибору
 */
function initFileDropZone() {
    const fileInput = document.getElementById("absence-document");
    const dropZone  = document.getElementById("file-drop-zone");
    const content   = document.getElementById("file-drop-content");

    if (!fileInput || !dropZone || !content) return;

    // Обробка вибору файлу через діалогове вікно
    fileInput.addEventListener("change", () => {
        handleFileChange(fileInput, dropZone, content);
    });

    // Обробка перетягування файлу (drag & drop)
    dropZone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropZone.style.borderColor = "var(--clr-blue)";
        dropZone.style.background  = "rgba(12, 131, 196, 0.07)";
    });

    dropZone.addEventListener("dragleave", () => {
        if (!dropZone.classList.contains("has-file")) {
            dropZone.style.borderColor = "";
            dropZone.style.background  = "";
        }
    });

    dropZone.addEventListener("drop", (e) => {
        e.preventDefault();
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            // Передаємо файл у прихований input
            const dataTransfer = new DataTransfer();
            dataTransfer.items.add(files[0]);
            fileInput.files = dataTransfer.files;
            handleFileChange(fileInput, dropZone, content);
        }
    });
}

/**
 * Оновлює зону завантаження після вибору файлу.
 * @param {HTMLInputElement} input    - прихований file input
 * @param {HTMLElement}      dropZone - видима зона drag-and-drop
 * @param {HTMLElement}      content  - внутрішній контент зони
 */
function handleFileChange(input, dropZone, content) {
    if (!input.files || input.files.length === 0) return;

    const file     = input.files[0];
    const fileSizeMb = (file.size / 1024 / 1024).toFixed(2);

    // Позначаємо зону як "має файл"
    dropZone.classList.add("has-file");

    // Оновлюємо текст всередині зони
    content.innerHTML = `
        <svg class="file-drop-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path stroke-linecap="round" stroke-linejoin="round"
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
        </svg>
        <span class="file-drop-text" style="color: #276749;">Файл вибрано: ${escapeHtml(file.name)}</span>
        <span class="file-drop-hint">${fileSizeMb} МБ — Натисніть щоб змінити</span>
    `;
}

/**
 * Екранує спеціальні HTML-символи для безпечного відображення імені файлу.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

// ============================================================
// 4. ОБРОБКА НАДСИЛАННЯ ФОРМИ
// ============================================================

/**
 * Підключає обробник події submit до форми.
 * Збирає дані з полів та надсилає їх через POST-запит на сервер.
 */
function initFormSubmit() {
    const form      = document.getElementById("absence-form");
    const submitBtn = document.getElementById("btn-submit");
    if (!form) return;

    form.addEventListener("submit", async (e) => {
        e.preventDefault();

        // Клієнтська валідація обов'язкових полів
        if (!validateForm(form)) return;

        // Блокуємо кнопку щоб уникнути подвійного надсилання
        if (submitBtn) {
            submitBtn.disabled = true;
            // Зберігаємо оригінальний вміст кнопки для відновлення
            submitBtn.dataset.originalHtml = submitBtn.innerHTML;
            submitBtn.textContent = "Надсилання...";
        }

        const dateInput = document.getElementById("absence-date");
        const reasonSelect = document.getElementById("absence-reason");
        const textarea = document.getElementById("absence-description");
        const fileInput = document.getElementById("absence-document");

        // Готуємо дані у форматі JSON
        const requestData = {
            absence_date: dateInput.value,
            reason: reasonSelect.value,
            description: textarea ? textarea.value.trim() : "",
            file_name: fileInput && fileInput.files.length > 0 ? fileInput.files[0].name : ""
        };

        // Виводимо дані перед відправкою у консоль для дебагу
        console.log("[ДЕНЬ-ПРОПУСКУ-ДЕБАГ] Відправка даних форми:", requestData);

        // Визначаємо URL для запиту (якщо запущено через Live Server на 5500, то направляємо на бекенд 8000)
        let apiUrl = "/api/absence/submit";
        if (window.location.protocol === "file:" || (window.location.port && window.location.port !== "8000")) {
            apiUrl = "http://127.0.0.1:8000/api/absence/submit";
        }

        try {
            const response = await fetch(apiUrl, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(requestData)
            });

            if (response.ok) {
                const result = await response.json();
                
                // Виводимо успішну відповідь у консоль
                console.log("[ДЕНЬ-ПРОПУСКУ-ДЕБАГ] Успішна відповідь сервера:", result);
                
                // Відображаємо модальне вікно успіху
                showSuccessModal("Ваш запит успішно відправлено на розгляд");
                
                // Очищаємо форму
                form.reset();
                resetFileDropZone();
                
                // Скидаємо лічильник символів
                const counter = document.getElementById("desc-counter");
                if (counter) {
                    counter.textContent = "0 / 1000";
                    counter.style.color = "var(--clr-grey)";
                }

                // Повертаємо сьогоднішню дату за замовчуванням
                setTodayAsDefault();
            } else {
                const errorData = await response.json();
                console.log("[ДЕНЬ-ПРОПУСКУ-ДЕБАГ] Помилка від сервера при відправці:", errorData);
                alert("Помилка при відправці запиту: " + (errorData.detail || "Невідома помилка"));
            }
        } catch (error) {
            console.error("[ДЕНЬ-ПРОПУСКУ-ДЕБАГ] Виняток під час надсилання форми:", error);
            alert("Сталася помилка з'єднання з сервером. Перевірте підключення.");
        } finally {
            // Розблоковуємо кнопку та повертаємо початковий вигляд
            if (submitBtn) {
                submitBtn.disabled = false;
                if (submitBtn.dataset.originalHtml) {
                    submitBtn.innerHTML = submitBtn.dataset.originalHtml;
                } else {
                    submitBtn.innerHTML = `
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
                        </svg>
                        Відправити заяву
                    `;
                }
            }
        }
    });
}

/**
 * Скидає кастомну зону завантаження файлу до початкового стану.
 */
function resetFileDropZone() {
    const fileInput = document.getElementById("absence-document");
    const dropZone  = document.getElementById("file-drop-zone");
    const content   = document.getElementById("file-drop-content");

    if (!fileInput || !dropZone || !content) return;

    // Очищаємо значення інпуту
    fileInput.value = "";
    
    // Скидаємо класи та стилі
    dropZone.classList.remove("has-file");
    dropZone.style.borderColor = "";
    dropZone.style.background  = "";

    // Повертаємо початкову HTML-структуру вмісту
    content.innerHTML = `
        <svg class="file-drop-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path stroke-linecap="round" stroke-linejoin="round"
                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
        </svg>
        <span class="file-drop-text">Натисніть або перетягніть файл сюди</span>
        <span class="file-drop-hint" id="file-hint">PDF, JPG, PNG, DOC — до 10 МБ</span>
    `;
}

/**
 * Перевіряє обов'язкові поля форми та підсвічує помилки.
 * @param {HTMLFormElement} form
 * @returns {boolean} true — якщо форма заповнена коректно
 */
function validateForm(form) {
    let isValid = true;

    // Перевіряємо поле дати
    const dateInput = form.querySelector("#absence-date");
    if (!dateInput || !dateInput.value) {
        markInvalid(dateInput, "Оберіть дату пропуску");
        isValid = false;
    } else {
        markValid(dateInput);
    }

    // Перевіряємо вибір причини
    const reasonSelect = form.querySelector("#absence-reason");
    if (!reasonSelect || !reasonSelect.value) {
        markInvalid(reasonSelect, "Оберіть причину пропуску");
        isValid = false;
    } else {
        markValid(reasonSelect);
    }

    return isValid;
}

/**
 * Підсвічує поле як некоректне та показує повідомлення про помилку.
 * @param {HTMLElement} el      - поле форми
 * @param {string}      message - текст помилки
 */
function markInvalid(el, message) {
    if (!el) return;
    el.style.borderColor = "#e53e3e";
    el.style.boxShadow   = "0 0 0 4px rgba(229, 62, 62, 0.12)";

    // Видаляємо старе повідомлення (якщо є)
    const parent = el.closest(".form-group") || el.parentElement;
    const old    = parent.querySelector(".error-msg");
    if (old) old.remove();

    // Додаємо нове повідомлення
    const msg = document.createElement("span");
    msg.className   = "error-msg";
    msg.textContent = message;
    msg.style.cssText = "font-size: 0.78rem; color: #e53e3e; font-weight: 600; margin-top: 2px;";
    parent.appendChild(msg);
}

/**
 * Знімає підсвітку помилки з поля.
 * @param {HTMLElement} el
 */
function markValid(el) {
    if (!el) return;
    el.style.borderColor = "";
    el.style.boxShadow   = "";

    const parent = el.closest(".form-group") || el.parentElement;
    const old    = parent.querySelector(".error-msg");
    if (old) old.remove();
}

// ============================================================
// 5. МОДАЛЬНЕ ВІКНО УСПІХУ
// ============================================================

/**
 * Відображає модальне вікно підтвердження успішного надсилання заяви.
 * Модальне вікно створюється динамічно та вставляється в body.
 * @param {string} customMessage - Необов'язковий текст повідомлення
 */
function showSuccessModal(customMessage) {
    // Перевіряємо, чи вже існує модальне вікно
    let overlay = document.getElementById("success-modal-overlay");

    const messageText = customMessage || "Ваша заява про пропуск передана куратору та відповідному викладачу. Очікуйте підтвердження.";

    if (!overlay) {
        // Створюємо модальне вікно програмно
        overlay = document.createElement("div");
        overlay.id        = "success-modal-overlay";
        overlay.className = "success-modal-overlay";
        overlay.innerHTML = `
            <div class="success-modal" role="dialog" aria-modal="true" aria-labelledby="success-title">
                <div class="success-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
                    </svg>
                </div>
                <h3 id="success-title">Заяву успішно надіслано!</h3>
                <p id="success-message">${messageText}</p>
                <a href="attendance.html" class="btn-modal-back">Повернутись до відвідуваності</a>
            </div>
        `;
        document.body.appendChild(overlay);
    } else {
        const msgEl = overlay.querySelector("#success-message");
        if (msgEl) {
            msgEl.textContent = messageText;
        }
    }

    // Показуємо з анімацією
    requestAnimationFrame(() => {
        overlay.classList.add("show");
    });

    // Закриваємо при кліку на фон overlay
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) {
            overlay.classList.remove("show");
        }
    });
}

