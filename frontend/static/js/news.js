// -*- coding: utf-8 -*-
// news.js
// Клієнтський скрипт для завантаження та рендерингу розширених новин коледжу.
// Усі коментарі написані українською мовою.

document.addEventListener("DOMContentLoaded", () => {
    // Завантажуємо стрічку новин з сервера
    fetchExtendedNewsFeed();
});

/**
 * Отримує повний список новин та відображає його на сторінці.
 */
async function fetchExtendedNewsFeed() {
    try {
        const response = await fetch("/api/news");
        if (!response.ok) {
            throw new Error("Помилка при завантаженні новин");
        }
        const newsItems = await response.json();
        const container = document.getElementById("news-container");

        if (!container) {
            console.error("Контейнер #news-container не знайдено!");
            return;
        }
        container.innerHTML = "";

        if (newsItems.length === 0) {
            container.innerHTML = "<p class='loading-text'>Стрічка новин наразі порожня.</p>";
            return;
        }

        newsItems.forEach(item => {
            const newsCard = document.createElement("div");
            newsCard.className = "news-extended-item";
            newsCard.id = "news-" + item.ID;
            
            // Формуємо список коментарів
            let commentsHtml = '';
            if (item.Comments && item.Comments.length > 0) {
                commentsHtml = item.Comments.map(c => `
                    <div class="comment-item">
                        <div class="comment-text">
                            <strong>${c.StudentName}</strong> [${c.CreatedAt}]: ${c.Text}
                        </div>
                    </div>
                `).join('');
            } else {
                commentsHtml = '<p class="loading-text" style="font-size: 0.9rem; margin-bottom: 1rem;">Ще немає коментарів. Будьте першим!</p>';
            }

            // Отримуємо поточну реакцію студента
            const curReaction = item.Reactions.CurrentUserReaction;

            newsCard.innerHTML = `
                <div class="news-header">
                    <h2 class="news-title">${item.Title}</h2>
                    <div class="news-meta">
                        <span class="news-date">${item.PublishedDate}</span>
                        <span class="news-author">${item.Author || "Невідомий автор"}</span>
                    </div>
                </div>
                <div class="news-body">
                    <p>${item.Content}</p>
                </div>
                
                <!-- Інтерактивна панель -->
                <div class="news-interaction-bar">
                    <div class="reactions-panel">
                        <button class="reaction-btn ${curReaction === 'happy' ? 'active-reaction' : ''}" onclick="toggleReaction(${item.ID}, 'happy')">
                            😊 <span class="reaction-count">${item.Reactions.Happy}</span>
                        </button>
                        <button class="reaction-btn ${curReaction === 'angry' ? 'active-reaction' : ''}" onclick="toggleReaction(${item.ID}, 'angry')">
                            😡 <span class="reaction-count">${item.Reactions.Angry}</span>
                        </button>
                        <button class="reaction-btn ${curReaction === 'sad' ? 'active-reaction' : ''}" onclick="toggleReaction(${item.ID}, 'sad')">
                            😢 <span class="reaction-count">${item.Reactions.Sad}</span>
                        </button>
                    </div>
                    <div>Коментарі (${item.Comments ? item.Comments.length : 0})</div>
                </div>
                
                <!-- Секція коментарів -->
                <div class="comments-section">
                    <div class="comments-list">
                        ${commentsHtml}
                    </div>
                    <form class="comment-form" onsubmit="submitComment(event, ${item.ID})">
                        <input type="text" class="comment-input" id="comment-input-${item.ID}" placeholder="Напишіть коментар..." required>
                        <button type="submit" class="comment-submit-btn">Надіслати</button>
                    </form>
                </div>
            `;
            container.appendChild(newsCard);
        });

        const urlParams = new URLSearchParams(window.location.search);
        const highlightId = urlParams.get('highlight');
        if (highlightId) {
            setTimeout(() => {
                const el = document.getElementById('news-' + highlightId);
                if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    el.style.border = '2px solid var(--clr-primary)';
                    el.style.boxShadow = '0 0 15px rgba(0, 123, 255, 0.3)';
                    setTimeout(() => {
                        el.style.border = '';
                        el.style.boxShadow = '';
                    }, 3000);
                }
            }, 300);
        }

    } catch (error) {
        console.error("Не вдалося завантажити новини:", error);
        const container = document.getElementById("news-container");
        if (container) {
            container.innerHTML = "<p class='loading-text text-danger'>Помилка завантаження даних. Спробуйте пізніше.</p>";
        }
    }
}

/**
 * Відправляє нову реакцію на сервер.
 */
async function toggleReaction(newsId, type) {
    try {
        const response = await fetch(`/api/news/${newsId}/react`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ reaction_type: type })
        });
        
        if (response.ok) {
            // Оновлюємо стрічку новин, щоб побачити нові цифри та активний емодзі
            fetchExtendedNewsFeed();
        } else {
            console.error("Помилка при збереженні реакції");
        }
    } catch (error) {
        console.error("Помилка мережі при реакції:", error);
    }
}

/**
 * Відправляє новий коментар на сервер.
 */
async function submitComment(event, newsId) {
    event.preventDefault(); // Запобігаємо перезавантаженню сторінки
    
    const inputElement = document.getElementById(`comment-input-${newsId}`);
    const text = inputElement.value.trim();
    
    if (!text) return;
    
    try {
        const response = await fetch(`/api/news/${newsId}/comment`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ text: text })
        });
        
        if (response.ok) {
            // Очищуємо поле вводу
            inputElement.value = '';
            // Перезавантажуємо стрічку для відображення нового коментаря
            fetchExtendedNewsFeed();
        } else {
            console.error("Помилка при відправці коментаря");
        }
    } catch (error) {
        console.error("Помилка мережі при коментарі:", error);
    }
}

