// -*- coding: utf-8 -*-
// login.js
// Клієнтський скрипт для обробки форми входу та валідації.
// Усі коментарі та повідомлення написані виключно українською мовою.

document.addEventListener("DOMContentLoaded", () => {
    const loginForm = document.getElementById("login-form");
    const loginInput = document.getElementById("login-input");
    const passwordInput = document.getElementById("password-input");
    const showPasswordCheckbox = document.getElementById("show-password-checkbox");
    const errorBox = document.getElementById("error-box");
    const errorMessage = document.getElementById("error-message");

    // 1. Функціонал показу/приховування пароля
    if (showPasswordCheckbox && passwordInput) {
        showPasswordCheckbox.addEventListener("change", function () {
            if (this.checked) {
                passwordInput.type = "text";
            } else {
                passwordInput.type = "password";
            }
        });
    }

    // 2. Валідація та відправка форми
    if (loginForm) {
        loginForm.addEventListener("submit", async (e) => {
            e.preventDefault();

            // Приховуємо попередні помилки
            errorBox.style.display = "none";
            errorMessage.textContent = "";

            const loginValue = loginInput.value.trim();
            const passwordValue = passwordInput.value;

            // Валідація логіна: для студентів 8 цифр, для персоналу - літери та цифри
            const isStudentFormat = /^\d{8}$/.test(loginValue);
            const isStaffFormat = /^[a-zA-Z0-9_.-]+$/.test(loginValue) && !isStudentFormat;
            
            if (!isStudentFormat && !isStaffFormat) {
                showError("Невірний формат логіну. Введіть 8 цифр (студент) або літери/цифри (співробітник).");
                return;
            }

            try {
                const response = await fetch("/api/auth/login", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        login: loginValue,
                        password: passwordValue
                    })
                });

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.detail || "Неправильний логін або пароль");
                }

                // Зберігаємо статус входу
                sessionStorage.setItem("loggedIn", "true");

                // Перенаправляємо на відповідну сторінку залежно від ролі
                if (data.Role === 'teacher' || data.Role === 'manager' || data.Role === 'admin') {
                    window.location.href = "admin_dashboard.html";
                } else {
                    window.location.href = data.Redirect || "home.html";
                }

            } catch (err) {
                console.error("Помилка авторизації:", err);
                showError(err.message || "Не вдалося з'єднатися з сервером.");
            }
        });
    }

    /**
     * Відображає блок помилки із заданим повідомленням.
     */
    function showError(message) {
        if (errorBox && errorMessage) {
            errorMessage.textContent = message;
            errorBox.style.display = "block";
            
            // Додаємо ефект тряски форми для привернення уваги
            const card = document.querySelector(".login-card");
            if (card) {
                card.style.animation = "none";
                // Тригер reflow для перезапуску анімації
                void card.offsetWidth;
                card.style.animation = "shake 0.4s ease";
            }
        }
    }
});
