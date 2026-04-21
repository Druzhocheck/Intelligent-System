/**
 * Система уведомлений
 */

class NotificationSystem {
    constructor() {
        this.container = null;
        this.notifications = new Map();
        this.defaultDuration = 5000;
        this.maxNotifications = 5;
        this.init();
    }
    
    // Инициализация системы уведомлений
    init() {
        this.container = document.getElementById('notificationsContainer');
        if (!this.container) {
            console.error('Контейнер уведомлений не найден');
            return;
        }
        
        // Проверяем настройки пользователя
        this.enabled = window.AppStorage?.getSetting('showNotifications', true) ?? true;
    }
    
    // Показать уведомление
    show(message, type = 'info', options = {}) {
        if (!this.enabled || !this.container) return null;
        
        const config = {
            title: options.title || this.getDefaultTitle(type),
            message: message,
            type: type,
            duration: options.duration ?? this.defaultDuration,
            persistent: options.persistent || false,
            actions: options.actions || [],
            icon: options.icon || this.getDefaultIcon(type),
            ...options
        };
        
        // Ограничиваем количество уведомлений
        if (this.notifications.size >= this.maxNotifications) {
            const oldestId = this.notifications.keys().next().value;
            this.hide(oldestId);
        }
        
        const notification = this.createNotification(config);
        this.container.appendChild(notification.element);
        
        // Анимация появления
        requestAnimationFrame(() => {
            notification.element.classList.add('show');
        });
        
        // Автоматическое скрытие
        if (!config.persistent && config.duration > 0) {
            notification.timer = setTimeout(() => {
                this.hide(notification.id);
            }, config.duration);
        }
        
        this.notifications.set(notification.id, notification);
        return notification.id;
    }
    
    // Создать элемент уведомления
    createNotification(config) {
        const id = 'notification_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        
        const element = document.createElement('div');
        element.className = `notification ${config.type}`;
        element.setAttribute('data-id', id);
        
        element.innerHTML = `
            <div class="notification-icon">${config.icon}</div>
            <div class="notification-content">
                <div class="notification-title">${config.title}</div>
                <p class="notification-message">${config.message}</p>
                ${config.actions.length > 0 ? this.createActions(config.actions) : ''}
            </div>
            <button class="notification-close" aria-label="Закрыть уведомление">×</button>
        `;
        
        // Обработчик закрытия
        const closeBtn = element.querySelector('.notification-close');
        closeBtn.addEventListener('click', () => {
            this.hide(id);
        });
        
        // Обработчики действий
        config.actions.forEach((action, index) => {
            const actionBtn = element.querySelector(`[data-action="${index}"]`);
            if (actionBtn && action.handler) {
                actionBtn.addEventListener('click', (e) => {
                    action.handler(e, id);
                    if (action.closeOnClick !== false) {
                        this.hide(id);
                    }
                });
            }
        });
        
        // Пауза таймера при наведении
        element.addEventListener('mouseenter', () => {
            const notification = this.notifications.get(id);
            if (notification && notification.timer) {
                clearTimeout(notification.timer);
                notification.timer = null;
            }
        });
        
        // Возобновление таймера при уходе курсора
        element.addEventListener('mouseleave', () => {
            const notification = this.notifications.get(id);
            if (notification && !config.persistent && config.duration > 0) {
                notification.timer = setTimeout(() => {
                    this.hide(id);
                }, 2000); // Сокращенное время после возобновления
            }
        });
        
        return {
            id,
            element,
            config,
            timer: null
        };
    }
    
    // Создать кнопки действий
    createActions(actions) {
        const actionsHtml = actions.map((action, index) => {
            const className = `notification-action ${action.type || 'default'}`;
            return `<button class="${className}" data-action="${index}">${action.text}</button>`;
        }).join('');
        
        return `<div class="notification-actions">${actionsHtml}</div>`;
    }
    
    // Скрыть уведомление
    hide(id) {
        const notification = this.notifications.get(id);
        if (!notification) return;
        
        // Очищаем таймер
        if (notification.timer) {
            clearTimeout(notification.timer);
        }
        
        // Анимация скрытия
        notification.element.classList.remove('show');
        
        // Удаляем элемент после анимации
        setTimeout(() => {
            if (notification.element.parentNode) {
                notification.element.parentNode.removeChild(notification.element);
            }
            this.notifications.delete(id);
        }, 300);
    }
    
    // Скрыть все уведомления
    hideAll() {
        const ids = Array.from(this.notifications.keys());
        ids.forEach(id => this.hide(id));
    }
    
    // Получить заголовок по умолчанию
    getDefaultTitle(type) {
        const titles = {
            success: 'Успешно',
            error: 'Ошибка',
            warning: 'Предупреждение',
            info: 'Информация'
        };
        return titles[type] || 'Уведомление';
    }
    
    // Получить иконку по умолчанию
    getDefaultIcon(type) {
        const icons = {
            success: '✅',
            error: '❌',
            warning: '⚠️',
            info: 'ℹ️'
        };
        return icons[type] || 'ℹ️';
    }
    
    // Включить/выключить уведомления
    setEnabled(enabled) {
        this.enabled = enabled;
        if (window.AppStorage) {
            window.AppStorage.setSetting('showNotifications', enabled);
        }
        
        if (!enabled) {
            this.hideAll();
        }
    }
    
    // Быстрые методы для разных типов уведомлений
    success(message, options = {}) {
        return this.show(message, 'success', options);
    }
    
    error(message, options = {}) {
        return this.show(message, 'error', {
            duration: 8000, // Ошибки показываем дольше
            ...options
        });
    }
    
    warning(message, options = {}) {
        return this.show(message, 'warning', {
            duration: 6000,
            ...options
        });
    }
    
    info(message, options = {}) {
        return this.show(message, 'info', options);
    }
    
    // Уведомление с подтверждением
    confirm(message, onConfirm, onCancel = null) {
        return this.show(message, 'warning', {
            title: 'Подтверждение',
            persistent: true,
            actions: [
                {
                    text: 'Да',
                    type: 'primary',
                    handler: () => {
                        if (onConfirm) onConfirm();
                    }
                },
                {
                    text: 'Отмена',
                    type: 'secondary',
                    handler: () => {
                        if (onCancel) onCancel();
                    }
                }
            ]
        });
    }
    
    // Уведомление о загрузке
    loading(message, options = {}) {
        return this.show(message, 'info', {
            title: 'Загрузка...',
            icon: '⏳',
            persistent: true,
            ...options
        });
    }
    
    // Обновить существующее уведомление
    update(id, message, type = null) {
        const notification = this.notifications.get(id);
        if (!notification) return false;
        
        const messageElement = notification.element.querySelector('.notification-message');
        if (messageElement) {
            messageElement.textContent = message;
        }
        
        if (type && type !== notification.config.type) {
            notification.element.className = `notification ${type} show`;
            const iconElement = notification.element.querySelector('.notification-icon');
            if (iconElement) {
                iconElement.textContent = this.getDefaultIcon(type);
            }
            const titleElement = notification.element.querySelector('.notification-title');
            if (titleElement) {
                titleElement.textContent = this.getDefaultTitle(type);
            }
        }
        
        return true;
    }
}

// Создаем глобальный экземпляр
window.Notifications = new NotificationSystem();