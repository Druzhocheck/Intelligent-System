
/* ===== FILE: utils.js ===== */

/**
 * Утилиты и вспомогательные функции
 */

// Утилиты для работы с DOM
const DOM = {
	// Получить элемент по ID
	get: (id) => document.getElementById(id),
    
	// Получить элементы по селектору
	getAll: (selector) => document.querySelectorAll(selector),
    
	// Создать элемент
	create: (tag, className = '', content = '') => {
		const element = document.createElement(tag);
		if (className) element.className = className;
		if (content) element.textContent = content;
		return element;
	},
    
	// Добавить класс
	addClass: (element, className) => {
		if (element) element.classList.add(className);
	},
    
	// Удалить класс
	removeClass: (element, className) => {
		if (element) element.classList.remove(className);
	},
    
	// Переключить класс
	toggleClass: (element, className) => {
		if (element) element.classList.toggle(className);
	},
    
	// Проверить наличие класса
	hasClass: (element, className) => {
		return element ? element.classList.contains(className) : false;
	}
};

// Утилиты для работы с событиями
const Events = {
	// Добавить обработчик события
	on: (element, event, handler) => {
		if (element) element.addEventListener(event, handler);
	},
    
	// Удалить обработчик события
	off: (element, event, handler) => {
		if (element) element.removeEventListener(event, handler);
	},
    
	// Добавить обработчик события один раз
	once: (element, event, handler) => {
		if (element) element.addEventListener(event, handler, { once: true });
	},
    
	// Предотвратить действие по умолчанию
	prevent: (event) => {
		event.preventDefault();
	},
    
	// Остановить всплытие события
	stop: (event) => {
		event.stopPropagation();
	}
};

// Утилиты для работы с данными
const Data = {
	// Проверить, является ли значение объектом
	isObject: (value) => {
		return value !== null && typeof value === 'object' && !Array.isArray(value);
	},
    
	// Проверить, является ли значение массивом
	isArray: (value) => {
		return Array.isArray(value);
	},
    
	// Проверить, является ли строка пустой
	isEmpty: (value) => {
		return !value || value.trim().length === 0;
	},
    
	// Глубокое клонирование объекта
	deepClone: (obj) => {
		if (obj === null || typeof obj !== 'object') return obj;
		if (obj instanceof Date) return new Date(obj.getTime());
		if (obj instanceof Array) return obj.map(item => Data.deepClone(item));
		if (typeof obj === 'object') {
			const cloned = {};
			Object.keys(obj).forEach(key => {
				cloned[key] = Data.deepClone(obj[key]);
			});
			return cloned;
		}
	},
    
	// Объединить объекты
	merge: (target, ...sources) => {
		if (!sources.length) return target;
		const source = sources.shift();
        
		if (Data.isObject(target) && Data.isObject(source)) {
			for (const key in source) {
				if (Data.isObject(source[key])) {
					if (!target[key]) Object.assign(target, { [key]: {} });
					Data.merge(target[key], source[key]);
				} else {
					Object.assign(target, { [key]: source[key] });
				}
			}
		}
        
		return Data.merge(target, ...sources);
	}
};

// Утилиты для работы с форматированием
const Format = {
	// Форматировать дату
	date: (date, options = {}) => {
		const defaultOptions = {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		};
        
		const formatOptions = { ...defaultOptions, ...options };
		return new Date(date).toLocaleDateString('ru-RU', formatOptions);
	},
    
	// Форматировать время
	time: (date) => {
		return new Date(date).toLocaleTimeString('ru-RU', {
			hour: '2-digit',
			minute: '2-digit'
		});
	},
    
	// Форматировать размер файла
	fileSize: (bytes) => {
		if (bytes === 0) return '0 Байт';
        
		const k = 1024;
		const sizes = ['Байт', 'КБ', 'МБ', 'ГБ'];
		const i = Math.floor(Math.log(bytes) / Math.log(k));
        
		return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
	},
    
	// Обрезать текст
	truncate: (text, length = 50) => {
		if (text.length <= length) return text;
		return text.substring(0, length) + '...';
	}
};

// Утилиты для работы с файлами
const Files = {
	// Проверить тип файла
	isValidType: (file, allowedTypes) => {
		return allowedTypes.includes(file.type) || 
			   allowedTypes.some(type => file.name.toLowerCase().endsWith(type.replace('*', '')));
	},
    
	// Прочитать файл как текст
	readAsText: (file) => {
		return new Promise((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = (e) => resolve(e.target.result);
			reader.onerror = (e) => reject(e);
			reader.readAsText(file);
		});
	},
    
	// Прочитать файл как JSON
	readAsJSON: async (file) => {
		try {
			const text = await Files.readAsText(file);
			return JSON.parse(text);
		} catch (error) {
			throw new Error('Ошибка парсинга JSON: ' + error.message);
		}
	},
    
	// Парсить CSV
	parseCSV: (text, delimiter = ',') => {
		const lines = text.split('\n').filter(line => line.trim());
		if (lines.length === 0) return [];
        
		const headers = lines[0].split(delimiter).map(h => h.trim());
		const data = [];
        
		for (let i = 1; i < lines.length; i++) {
			const values = lines[i].split(delimiter).map(v => v.trim());
			const row = {};
            
			headers.forEach((header, index) => {
				row[header] = values[index] || '';
			});
            
			data.push(row);
		}
        
		return data;
	},
    
	// Скачать данные как файл
	download: (data, filename, type = 'application/json') => {
		const blob = new Blob([data], { type });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = filename;
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		URL.revokeObjectURL(url);
	}
};

// Утилиты для работы с координатами
const Geo = {
	// Проверить валидность координат
	isValidCoordinate: (lat, lng) => {
		return !isNaN(lat) && !isNaN(lng) && 
			   lat >= -90 && lat <= 90 && 
			   lng >= -180 && lng <= 180;
	},
    
	// Конвертировать градусы в радианы
	toRadians: (degrees) => {
		return degrees * (Math.PI / 180);
	},
    
	// Конвертировать радианы в градусы
	toDegrees: (radians) => {
		return radians * (180 / Math.PI);
	},
    
	// Вычислить расстояние между двумя точками (формула Haversine)
	distance: (lat1, lng1, lat2, lng2) => {
		const R = 6371; // Радиус Земли в км
		const dLat = Geo.toRadians(lat2 - lat1);
		const dLng = Geo.toRadians(lng2 - lng1);
        
		const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
				  Math.cos(Geo.toRadians(lat1)) * Math.cos(Geo.toRadians(lat2)) *
				  Math.sin(dLng / 2) * Math.sin(dLng / 2);
        
		const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
		return R * c;
	},
    
	// Форматировать координаты
	formatCoordinates: (lat, lng, precision = 6) => {
		return `${lat.toFixed(precision)}, ${lng.toFixed(precision)}`;
	}
};

// Утилиты для работы с анимациями
const Animation = {
	// Плавная прокрутка к элементу
	scrollTo: (element, duration = 500) => {
		const start = window.pageYOffset;
		const target = element.offsetTop;
		const distance = target - start;
		let startTime = null;
        
		const animate = (currentTime) => {
			if (startTime === null) startTime = currentTime;
			const timeElapsed = currentTime - startTime;
			const progress = Math.min(timeElapsed / duration, 1);
            
			window.scrollTo(0, start + distance * Animation.easeInOutQuad(progress));
            
			if (progress < 1) {
				requestAnimationFrame(animate);
			}
		};
        
		requestAnimationFrame(animate);
	},
    
	// Функция плавности анимации
	easeInOutQuad: (t) => {
		return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
	},
    
	// Задержка
	delay: (ms) => {
		return new Promise(resolve => setTimeout(resolve, ms));
	}
};

// Утилиты для работы с темами
const Theme = {
	// Получить текущую тему
	get: () => {
		return document.documentElement.getAttribute('data-theme') || 'light';
	},
    
	// Установить тему
	set: (theme) => {
		document.documentElement.setAttribute('data-theme', theme);
		localStorage.setItem('theme', theme);
	},
    
	// Переключить тему
	toggle: () => {
		const current = Theme.get();
		const newTheme = current === 'light' ? 'dark' : 'light';
		Theme.set(newTheme);
		return newTheme;
	},
    
	// Инициализировать тему
	init: () => {
		const saved = localStorage.getItem('theme');
		const theme = saved || 'dark';
		Theme.set(theme);
	}
};

// Экспорт утилит
window.Utils = {
	DOM,
	Events,
	Data,
	Format,
	Files,
	Geo,
	Animation,
	Theme
};




/* ===== FILE: storage.js ===== */

/**
 * Модуль для работы с локальным хранилищем
 */

class Storage {
    constructor() {
        this.prefix = 'geodata_';
        this.version = '1.0';
        this.init();
    }
    
    // Инициализация хранилища
    init() {
        // Проверяем версию и мигрируем данные если нужно
        const currentVersion = this.get('version');
        if (currentVersion !== this.version) {
            this.migrate(currentVersion, this.version);
            this.set('version', this.version);
        }
    }
    
    // Миграция данных между версиями
    migrate(from, to) {
        console.log(`Миграция данных с версии ${from} на ${to}`);
        // Здесь можно добавить логику миграции при необходимости
    }
    
    // Получить значение из хранилища
    get(key, defaultValue = null) {
        try {
            const item = localStorage.getItem(this.prefix + key);
            if (item === null) return defaultValue;
            
            const parsed = JSON.parse(item);
            
            // Проверяем срок действия
            if (parsed.expires && Date.now() > parsed.expires) {
                this.remove(key);
                return defaultValue;
            }
            
            return parsed.value;
        } catch (error) {
            console.error('Ошибка чтения из localStorage:', error);
            return defaultValue;
        }
    }
    
    // Сохранить значение в хранилище
    set(key, value, ttl = null) {
        try {
            const item = {
                value: value,
                timestamp: Date.now(),
                expires: ttl ? Date.now() + ttl : null
            };
            
            localStorage.setItem(this.prefix + key, JSON.stringify(item));
            return true;
        } catch (error) {
            console.error('Ошибка записи в localStorage:', error);
            
            // Если места недостаточно, очищаем старые данные
            if (error.name === 'QuotaExceededError') {
                this.cleanup();
                try {
                    localStorage.setItem(this.prefix + key, JSON.stringify({
                        value: value,
                        timestamp: Date.now(),
                        expires: ttl ? Date.now() + ttl : null
                    }));
                    return true;
                } catch (retryError) {
                    console.error('Повторная ошибка записи в localStorage:', retryError);
                }
            }
            
            return false;
        }
    }
    
    // Удалить значение из хранилища
    remove(key) {
        try {
            localStorage.removeItem(this.prefix + key);
            return true;
        } catch (error) {
            console.error('Ошибка удаления из localStorage:', error);
            return false;
        }
    }
    
    // Проверить существование ключа
    has(key) {
        return localStorage.getItem(this.prefix + key) !== null;
    }
    
    // Получить все ключи с префиксом
    keys() {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith(this.prefix)) {
                keys.push(key.substring(this.prefix.length));
            }
        }
        return keys;
    }
    
    // Очистить все данные приложения
    clear() {
        const keys = this.keys();
        keys.forEach(key => this.remove(key));
    }
    
    // Очистка устаревших данных
    cleanup() {
        const keys = this.keys();
        const now = Date.now();
        
        keys.forEach(key => {
            try {
                const item = JSON.parse(localStorage.getItem(this.prefix + key));
                if (item.expires && now > item.expires) {
                    this.remove(key);
                }
            } catch (error) {
                // Удаляем поврежденные записи
                this.remove(key);
            }
        });
    }
    
    // Получить размер используемого хранилища
    getSize() {
        let total = 0;
        const keys = this.keys();
        
        keys.forEach(key => {
            const item = localStorage.getItem(this.prefix + key);
            if (item) {
                total += item.length;
            }
        });
        
        return total;
    }
    
    // Экспорт данных
    export() {
        const data = {};
        const keys = this.keys();
        
        keys.forEach(key => {
            data[key] = this.get(key);
        });
        
        return {
            version: this.version,
            timestamp: Date.now(),
            data: data
        };
    }
    
    // Импорт данных
    import(exportedData) {
        try {
            if (!exportedData.data) {
                throw new Error('Неверный формат данных для импорта');
            }
            
            Object.keys(exportedData.data).forEach(key => {
                this.set(key, exportedData.data[key]);
            });
            
            return true;
        } catch (error) {
            console.error('Ошибка импорта данных:', error);
            return false;
        }
    }
}

// Специализированные методы для работы с данными приложения
class AppStorage extends Storage {
    constructor() {
        super();
    }
    
    // История запросов
    getHistory() {
        return this.get('history', []);
    }
    
    setHistory(history) {
        return this.set('history', history);
    }
    
    addHistoryItem(item) {
        const history = this.getHistory();
        history.unshift({
            ...item,
            id: Date.now() + Math.random(),
            timestamp: Date.now()
        });
        
        // Ограничиваем размер истории
        const maxItems = this.getSettings().maxHistoryItems || 100;
        if (history.length > maxItems) {
            history.splice(maxItems);
        }
        
        return this.setHistory(history);
    }
    
    clearHistory() {
        return this.set('history', []);
    }
    
    // Настройки приложения
    getSettings() {
        return this.get('settings', {
            theme: 'light',
            autoSave: true,
            showNotifications: true,
            maxHistoryItems: 100,
            chatPosition: { x: 0, y: 0 }
        });
    }
    
    setSettings(settings) {
        const current = this.getSettings();
        return this.set('settings', { ...current, ...settings });
    }
    
    getSetting(key, defaultValue = null) {
        const settings = this.getSettings();
        return settings[key] !== undefined ? settings[key] : defaultValue;
    }
    
    setSetting(key, value) {
        const settings = this.getSettings();
        settings[key] = value;
        return this.setSettings(settings);
    }
    
    // Позиция чата
    getChatPosition() {
        return this.getSetting('chatPosition', { x: 0, y: 0 });
    }
    
    setChatPosition(position) {
        return this.setSetting('chatPosition', position);
    }
    
    // Последние загруженные данные
    getLastData() {
        return this.get('lastData', null);
    }
    
    setLastData(data) {
        return this.set('lastData', data, 24 * 60 * 60 * 1000); // TTL 24 часа
    }
    
    // Кэш обработанных данных
    getCachedResult(key) {
        return this.get(`cache_${key}`, null);
    }
    
    setCachedResult(key, result) {
        return this.set(`cache_${key}`, result, 60 * 60 * 1000); // TTL 1 час
    }
    
    clearCache() {
        const keys = this.keys();
        keys.forEach(key => {
            if (key.startsWith('cache_')) {
                this.remove(key);
            }
        });
    }
    
    // Статистика использования
    getStats() {
        return this.get('stats', {
            totalQueries: 0,
            successfulQueries: 0,
            errorQueries: 0,
            lastUsed: null,
            favoriteDataType: null
        });
    }
    
    updateStats(update) {
        const stats = this.getStats();
        const newStats = { ...stats, ...update, lastUsed: Date.now() };
        return this.set('stats', newStats);
    }
    
    incrementStat(key) {
        const stats = this.getStats();
        stats[key] = (stats[key] || 0) + 1;
        return this.set('stats', stats);
    }
}

// Создаем глобальный экземпляр
window.AppStorage = new AppStorage();

// Экспортируем классы для возможного расширения
window.Storage = Storage;
window.AppStorageClass = AppStorage;



/* ===== FILE: notifications.js ===== */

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
            success: 'OK',
            error: 'ERR',
            warning: 'WARN',
            info: 'INFO'
        };
        return icons[type] || 'INFO';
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
            icon: 'LOAD',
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



/* ===== FILE: speechRecognition.js ===== */

/**
 * Модуль распознавания речи для чатобота
 * Использует Web Speech API (встроенный API браузера)
 * Поддерживает: Chrome, Edge, Opera (с русским языком)
 */

class SpeechRecognitionModule {
    constructor() {
        // Проверяем поддержку Web Speech API
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        this.SpeechRecognition = SpeechRecognition;
        this.recognition = null;
        this.isListening = false;
        this.transcript = '';
        this.isFinalTranscript = false;
        this.button = null;
        this.statusDisplay = null;
        this.isSupported = !!SpeechRecognition;
        
        if (SpeechRecognition) {
            this.init();
        } else {
            console.warn('[SPEECH] Web Speech API не поддерживается браузером');
            this.showBrowserWarning();
        }
    }

    init() {
        this.recognition = new this.SpeechRecognition();
        this.setupRecognitionSettings();
        this.setupEventListeners();
        console.log('[SPEECH] Модуль распознавания речи инициализирован');
    }

    setupRecognitionSettings() {
        // Язык: русский
        this.recognition.lang = 'ru-RU';
        
        // Позволяет непрерывное распознавание (может быть несколько результатов)
        this.recognition.continuous = false;
        
        // Вернуть все промежуточные результаты
        this.recognition.interimResults = true;
        
        // Максимальное количество результатов
        this.recognition.maxAlternatives = 1;
    }

    setupEventListeners() {
        this.recognition.onstart = () => {
            this.isListening = true;
            this.transcript = '';
            this.isFinalTranscript = false;
            this.updateButtonState();
            this.updateStatus('Идёт запись. Нажмите снова для остановки');
            console.log('[SPEECH] Запущено распознавание');
        };

        this.recognition.onresult = (event) => {
            let interimTranscript = '';

            for (let i = event.resultIndex; i < event.results.length; i++) {
                const transcript = event.results[i][0].transcript;
                const confidence = Math.round(event.results[i][0].confidence * 100);

                if (event.results[i].isFinal) {
                    this.transcript += transcript + ' ';
                    this.isFinalTranscript = true;
                    console.log(`[SPEECH] Распознано (${confidence}%): ${transcript}`);
                } else {
                    interimTranscript += transcript;
                }
            }

            // Отображаем промежуточный результат
            if (interimTranscript) {
                this.updateStatus('Черновик: ' + interimTranscript);
            } else if (this.transcript) {
                this.updateStatus('Распознано: ' + this.transcript.trim());
            }
        };

        this.recognition.onerror = (event) => {
            console.error('[SPEECH] Ошибка распознавания:', event.error);
            let errorMessage = 'Ошибка: ';
            
            switch (event.error) {
                case 'network':
                    errorMessage += 'проблема сети';
                    break;
                case 'audio':
                    errorMessage += 'проблема с микрофоном (проверьте подключение)';
                    break;
                case 'not-allowed':
                    errorMessage += 'доступ к микрофону запрещён (измените настройки браузера)';
                    break;
                case 'no-speech':
                    errorMessage += 'речь не обнаружена (попробуйте ещё)';
                    break;
                case 'bad-grammar':
                    errorMessage += 'ошибка в языке (выберите русский язык)';
                    break;
                default:
                    errorMessage += event.error;
            }
            
            this.updateStatus(errorMessage);
            this.stopListening();
        };

        this.recognition.onend = () => {
            this.isListening = false;
            this.updateButtonState();
            
            // Если было распознавание, отправляем результат
            if (this.isFinalTranscript && this.transcript.trim()) {
                console.log('[SPEECH] Отправка результата:', this.transcript.trim());
                this.updateStatus('✨ Текст скопирован в поле ввода');
                setTimeout(() => {
                    if (this.statusDisplay) {
                        this.statusDisplay.textContent = '';
                    }
                }, 2000);
                this.onTranscriptComplete(this.transcript.trim());
            } else if (!this.isFinalTranscript) {
                this.updateStatus('Микрофон готов к работе');
            }
        };
    }

    startListening() {
        if (!this.recognition) {
            this.showBrowserWarning();
            return;
        }

        if (this.isListening) {
            this.stopListening();
            return;
        }

        // Запрашиваем доступ к микрофону и начинаем прослушивание
        try {
            this.recognition.start();
            console.log('[SPEECH] Запрос доступа к микрофону отправлен');
        } catch (e) {
            console.error('[SPEECH] Ошибка при запуске:', e);
            if (e.message.includes('already started')) {
                // Может быть уже запущено
                console.log('[SPEECH] Распознавание уже запущено');
            }
        }
    }

    stopListening() {
        if (this.recognition && this.isListening) {
            this.recognition.stop();
            this.isListening = false;
            this.updateButtonState();
        }
    }

    updateButtonState() {
        if (!this.button) return;
        
        if (this.isListening) {
            this.button.classList.add('recording');
            const icon = this.button.querySelector('.voice-icon');
            const text = this.button.querySelector('span:not(.voice-icon)');
            if (icon) icon.textContent = 'STOP';
            if (text) text.textContent = 'Стоп';
            this.button.style.backgroundColor = '#dc2626';
        } else {
            this.button.classList.remove('recording');
            const icon = this.button.querySelector('.voice-icon');
            const text = this.button.querySelector('span:not(.voice-icon)');
            if (icon) icon.textContent = 'MIC';
            if (text) text.textContent = 'Голос';
            this.button.style.backgroundColor = '';
        }
    }

    updateStatus(message) {
        if (this.statusDisplay) {
            this.statusDisplay.textContent = message;
            this.statusDisplay.style.opacity = '1';
        }
    }

    showBrowserWarning() {
        console.warn('[SPEECH] Браузер не поддерживает Web Speech API');
    }

    // Переопределяется в chat.js для интеграции с чатом
    onTranscriptComplete(text) {
        console.log('[SPEECH] Результат распознавания:', text);
    }
}

window.SpeechRecognitionModule = new SpeechRecognitionModule();




/* ===== FILE: offlineAudioRecorder.js ===== */

/**
 * Модуль офлайн-распознавания речи (Whisper на сервере)
 * Записывает аудио в браузере и отправляет на сервер для обработки
 */

class OfflineAudioRecorder {
    constructor() {
        this.mediaRecorder = null;
        this.audioChunks = [];
        this.isRecording = false;
        this.stream = null;
        this.button = null;
        this.statusDisplay = null;
        this.isSupported = !!navigator.mediaDevices?.getUserMedia;
        this.lastAudioBlob = null;  // Сохраняем последний блоб для отправки
        
        console.log('[AUDIO] OfflineAudioRecorder инициализирован, поддержка:', this.isSupported);
    }

    /**
     * Получить поддерживаемый браузером MIME type для аудиозаписи
     * Приоритизирует форматы в порядке совместимости с Whisper
     */
    getSupportedMimeType() {
        // Попробуем форматы в порядке приоритета
        const mimeTypes = [
            'audio/webm',
            'audio/webm;codecs=opus',
            'audio/wav',
            'audio/mp4',
            'audio/ogg'
        ];
        
        for (const mimeType of mimeTypes) {
            if (MediaRecorder.isTypeSupported(mimeType)) {
                console.log(`[AUDIO] Поддерживаемый MIME type: ${mimeType}`);
                return mimeType;
            }
        }
        
        // Если ничего не поддерживается, используем по умолчанию
        console.warn('[AUDIO] Используется MIME type по умолчанию');
        return '';
    }

    /**
     * Получить имя файла и расширение по MIME типу
     */
    getFilenameByMimeType(mimeType) {
        if (!mimeType) return 'recording.wav';
        
        if (mimeType.includes('webm')) return 'recording.webm';
        if (mimeType.includes('ogg')) return 'recording.ogg';
        if (mimeType.includes('mp4')) return 'recording.mp4';
        if (mimeType.includes('mp3')) return 'recording.mp3';
        if (mimeType.includes('wav')) return 'recording.wav';
        
        return 'recording.wav';  // default
    }

    async startRecording() {
        if (!this.isSupported) {
            this.updateStatus('Ошибка: браузер не поддерживает запись аудио');
            console.warn('[AUDIO] Браузер не поддерживает Web Audio API');
            return false;
        }

        try {
            // Запрашиваем доступ к микрофону
            this.updateStatus('Запрос доступа к микрофону...');
            
            this.stream = await navigator.mediaDevices.getUserMedia({ 
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                }
            });
            
            // Создаём MediaRecorder
            this.mediaRecorder = new MediaRecorder(this.stream, {
                // Пробуем разные MIME типы для лучшей совместимости
                mimeType: this.getSupportedMimeType()
            });
            
            console.log('[AUDIO] Используется MIME type:', this.mediaRecorder.mimeType);
            
            this.audioChunks = [];
            
            // Обработчик при записи данных
            this.mediaRecorder.ondataavailable = (e) => {
                this.audioChunks.push(e.data);
            };
            
            // Обработчик при остановке
            this.mediaRecorder.onstop = () => {
                const mimeType = this.mediaRecorder?.mimeType || 'audio/webm';
                this.onRecordingComplete(new Blob(this.audioChunks, { type: mimeType }));
            };
            
            // Начинаем запись
            this.mediaRecorder.start();
            this.isRecording = true;
            this.updateButtonState();
            this.updateStatus('Запись... нажмите стоп для завершения');
            
            console.log('[AUDIO] Запись началась');
            return true;
            
        } catch (error) {
            let errorMsg = 'Ошибка доступа к микрофону: ';
            
            if (error.name === 'NotAllowedError') {
                errorMsg += 'доступ запрещён (проверьте разрешения браузера)';
            } else if (error.name === 'NotFoundError') {
                errorMsg += 'микрофон не найден';
            } else if (error.name === 'NotReadableError') {
                errorMsg += 'микрофон уже используется';
            } else {
                errorMsg += error.message;
            }
            
            this.updateStatus(errorMsg);
            console.error('[AUDIO] Ошибка:', error);
            return false;
        }
    }

    /**
     * Остановить запись
     */
    stopRecording() {
        if (!this.isRecording || !this.mediaRecorder) {
            return;
        }

        this.mediaRecorder.stop();
        this.isRecording = false;
        
        // Закрываем доступ к микрофону
        if (this.stream) {
            this.stream.getTracks().forEach(track => track.stop());
            this.stream = null;
        }
        
        this.updateButtonState();
        this.updateStatus('Отправка на сервер...');
        console.log('[AUDIO] Запись остановлена');
    }

    /**
     * Callback при завершении записи (отправляет на сервер)
     */
    async onRecordingComplete(audioBlob) {
        console.log(`[AUDIO] Запись завершена, размер: ${audioBlob.size} байт`);
        console.log(`[AUDIO] MIME тип блоба: ${audioBlob.type}`);
        
        // Сохраняем блоб для использования в sendAudioToServer
        this.lastAudioBlob = audioBlob;
        
        // Отправляем аудио на сервер
        await this.sendAudioToServer(audioBlob);
    }

    /**
     * Отправить аудио на сервер для распознавания
     */
    async sendAudioToServer(audioBlob) {
        try {
            this.updateStatus('📤 Проверка готовности сервера...');
            
            // Сначала проверяем статус модели
            const statusResponse = await fetch('/api/audio-status');
            const statusData = await statusResponse.json();
            
            console.log('[AUDIO] Статус сервера:', statusData);
            
            if (statusData.status === 'initializing') {
                const msg = statusData.details ? 
                    `Загрузка модели: ${statusData.details}` :
                    `Загрузка модели: ${statusData.message}`;
                this.updateStatus(msg);
                console.log('[AUDIO] Модель загружается');
                return;
            }
            
            if (statusData.status === 'error' || statusData.status === 'not_initialized') {
                let errorMsg = statusData.message || 'Обработчик не готов';
                if (statusData.details) {
                    errorMsg += ` - ${statusData.details}`;
                }
                this.updateStatus(`Ошибка: ${errorMsg}`);
                console.log('[AUDIO] Ошибка:', errorMsg);
                return;
            }
            
            this.updateStatus('📤 Отправка аудио на сервер...');
            
            // Создаём FormData для отправки файла
            const formData = new FormData();
            
            // Отправляем блоб с информацией о MIME типе
            const mimeType = this.mediaRecorder?.mimeType || audioBlob?.type || 'audio/webm';
            const filename = this.getFilenameByMimeType(mimeType);
            
            console.log(`[AUDIO] Отправка аудио, MIME: ${mimeType}, формат: ${filename}`);
            formData.append('audio', audioBlob, filename);
            
            // Отправляем на сервер
            const response = await fetch('/api/recognize-audio', {
                method: 'POST',
                body: formData
            });

            const rawText = await response.text();
            let result;
            try {
                result = rawText ? JSON.parse(rawText) : {};
            } catch (parseError) {
                throw new Error(`Сервер вернул не-JSON ответ (${response.status}). ${rawText.slice(0, 180)}`);
            }
            
            console.log('[AUDIO] Ответ сервера:', result);
            
            if (!response.ok) {
                if (result.status === 'initializing') {
                    this.updateStatus(`Модель загружается. ${result.message}`);
                } else {
                    throw new Error(result.message || `HTTP ${response.status}`);
                }
                return;
            }
            
            if (result.status === 'ok') {
                console.log('[AUDIO] Текст распознан:', result.text);
                this.updateStatus(`Распознано (${result.duration} сек, точность ${Math.round(result.confidence*100)}%)`);
                
                // Отправляем распознанный текст в callback
                this.onTranscriptComplete(result.text);
                
                // Очищаем статус через 2 секунды
                setTimeout(() => {
                    if (this.statusDisplay) {
                        this.statusDisplay.textContent = '';
                    }
                }, 2000);
            } else {
                throw new Error(result.message || 'Неизвестная ошибка');
            }
            
        } catch (error) {
            console.error('[AUDIO] Ошибка при отправке:', error);
            this.updateStatus(`Ошибка: ${error.message}`);
        }
    }

    /**
     * Обновить состояние кнопки
     */
    updateButtonState() {
        if (!this.button) return;
        
        if (this.isRecording) {
            this.button.classList.add('recording');
            const icon = this.button.querySelector('.voice-icon');
            const text = this.button.querySelector('span:not(.voice-icon)');
            if (icon) icon.textContent = 'STOP';
            if (text) text.textContent = 'Стоп';
            this.button.style.backgroundColor = '#dc2626';
        } else {
            this.button.classList.remove('recording');
            const icon = this.button.querySelector('.voice-icon');
            const text = this.button.querySelector('span:not(.voice-icon)');
            if (icon) icon.textContent = 'MIC';
            if (text) text.textContent = 'Голос';
            this.button.style.backgroundColor = '';
        }
    }

    /**
     * Обновить отображение статуса
     */
    updateStatus(message) {
        if (this.statusDisplay) {
            this.statusDisplay.textContent = message;
            this.statusDisplay.style.opacity = '1';
        }
    }

    /**
     * Переопределяется в chat.js для интеграции
     */
    onTranscriptComplete(text) {
        console.log('[AUDIO] Результат распознавания:', text);
    }

    /**
     * Получить информацию о поддержке браузера
     */
    getCapabilities() {
        return {
            supported: this.isSupported,
            mediaRecorder: !!window.MediaRecorder,
            getUserMedia: !!navigator.mediaDevices?.getUserMedia,
            webAudioApi: !!window.AudioContext || !!window.webkitAudioContext
        };
    }
}

window.OfflineAudioRecorder = new OfflineAudioRecorder();




/* ===== FILE: chat.js ===== */

/* ChatSystem — lightweight chat UI that calls backend /api/init and /api/chat
   - On open: triggers /api/init to start model initialization (non-blocking)
   - On send: POSTs {message} to /api/chat and displays the response
*/

class ChatSystem {
    constructor() {
        this.isOpen = false;
        this.messages = [];
        this.elements = {};
        this.audioMode = 'online'; // 'online' или 'offline'
        this.position = { x: 0, y: 0 };
        this.runtimeInitialized = false;
        this.modelStatus = 'unknown';
        this.modelStatusPollTimer = null;
        this.init();
    }

    init() {
        this.bindElements();
        this.bindEvents();
        this.initDrag();
        this.loadPosition();
        this.loadMessages();
        this.setupResponses();
        this.handleLayoutMode();
    }

    isDockedMode() {
        return window.matchMedia('(min-width: 769px)').matches;
    }

    handleLayoutMode() {
        if (this.isDockedMode()) {
            this.isOpen = true;
            this.elements.overlay?.classList.remove('show');
            this.initializeRuntime();
        } else {
            this.isOpen = false;
            this.elements.overlay?.classList.remove('show');
        }
    }

    initializeRuntime() {
        if (this.runtimeInitialized) return;
        this.runtimeInitialized = true;
        this.initModel();
        this.setupSpeechRecognition();
        this.setupOfflineAudioRecorder();
        if (this.audioMode === 'offline') {
            this.checkAudioProcessorStatus();
        }
    }

    setModelStatus(status, message = '') {
        this.modelStatus = status;
        const isReady = status === 'ready';

        if (this.elements.input) {
            this.elements.input.disabled = !isReady;
            this.elements.input.placeholder = isReady
                ? 'Введите ваше сообщение...'
                : 'Модель инициализируется...';
        }

        if (this.elements.sendBtn) {
            this.elements.sendBtn.disabled = !isReady;
        }

        if (this.elements.voiceStatus) {
            if (status === 'initializing') {
                this.elements.voiceStatus.textContent = message || 'Модель инициализируется, подождите...';
            } else if (status === 'error') {
                this.elements.voiceStatus.textContent = message || 'Ошибка инициализации модели';
            } else {
                this.elements.voiceStatus.textContent = '';
            }
        }
    }

    startModelStatusPolling() {
        if (this.modelStatusPollTimer) return;

        this.modelStatusPollTimer = setInterval(async () => {
            try {
                const response = await fetch('/api/model-status');
                const data = await response.json();

                if (data.status === 'ready') {
                    this.setModelStatus('ready');
                    this.stopModelStatusPolling();
                    this.addMessage('Модель готова. Можно отправлять запросы.', 'system');
                    return;
                }

                if (data.status === 'error') {
                    this.setModelStatus('error', data.message || 'Ошибка инициализации модели');
                    this.stopModelStatusPolling();
                    this.addMessage(data.message || 'Ошибка инициализации модели', 'system');
                    return;
                }

                if (data.status === 'initializing') {
                    this.setModelStatus('initializing', data.message || 'Модель инициализируется...');
                } else {
                    this.setModelStatus('not_ready', data.message || 'Модель не инициализирована');
                }
            } catch (e) {
                console.warn('[CHAT] Ошибка опроса статуса модели:', e);
            }
        }, 3000);
    }

    stopModelStatusPolling() {
        if (!this.modelStatusPollTimer) return;
        clearInterval(this.modelStatusPollTimer);
        this.modelStatusPollTimer = null;
    }

    bindElements() {
        this.elements.overlay = document.getElementById('chatOverlay');
        this.elements.window = document.getElementById('chatWindow');
        this.elements.header = this.elements.window?.querySelector('.chat-header');
        this.elements.messages = document.getElementById('chatMessages');
        this.elements.input = document.getElementById('chatInput');
        this.elements.sendBtn = document.getElementById('sendChatBtn');
        this.elements.closeBtn = document.getElementById('closeChatBtn');
        this.elements.clearHistoryBtn = document.getElementById('clearHistoryChat');
        this.elements.voiceBtn = document.getElementById('voiceChatBtn');
        this.elements.voiceStatus = document.getElementById('voiceStatus');
        this.elements.audioModeToggle = document.getElementById('audioModeToggle');
    }

    bindEvents() {
        const dialogBtn = document.getElementById('dialogBtn');
        if (dialogBtn) dialogBtn.addEventListener('click', () => this.open());
        if (this.elements.closeBtn) this.elements.closeBtn.addEventListener('click', () => this.close());
        if (this.elements.sendBtn) this.elements.sendBtn.addEventListener('click', () => this.sendMessage());
        
        // Кнопка микрофона для распознавания речи
        if (this.elements.voiceBtn) {
            this.elements.voiceBtn.addEventListener('click', () => this.toggleVoiceInput());
            console.log('[CHAT] Кнопка микрофона успешно привязана');
        } else {
            console.warn('[CHAT] Кнопка микрофона не найдена');
        }
        
        // Кнопка переключения режима аудио (онлайн/офлайн)
        if (this.elements.audioModeToggle) {
            this.elements.audioModeToggle.addEventListener('click', () => this.toggleAudioMode());
            console.log('[CHAT] Кнопка переключения режима успешно привязана');
        } else {
            console.warn('[CHAT] Кнопка переключения режима не найдена');
        }
        
        // Кнопка очистки истории
        if (this.elements.clearHistoryBtn) {
            this.elements.clearHistoryBtn.addEventListener('click', () => this.clearHistory());
            console.log('[DEBUG] Кнопка очистки истории успешно привязана');
        } else {
            console.warn('[WARNING] Кнопка очистки истории не найдена');
        }
        
        if (this.elements.input) {
            this.elements.input.addEventListener('keypress', (e) => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.sendMessage(); }
            });
        }
        window.addEventListener('resize', () => this.handleLayoutMode());
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.isOpen && !this.isDockedMode()) this.close();
        });
    }

    initDrag() {
        /**
         * Инициализирует функцию перемещения окна чата
         */
        if (!this.elements.header || !this.elements.window || this.isDockedMode()) return;

        let isDragging = false;
        let currentX = 0;
        let currentY = 0;
        let initialX = 0;
        let initialY = 0;

        this.elements.header.addEventListener('mousedown', (e) => {
            if (this.isDockedMode()) {
                return;
            }
            // Не драгим если клик на закрывающей кнопке или другом элементе управления
            if (e.target.closest('.close-btn, .chat-controls button')) {
                return;
            }

            isDragging = true;
            initialX = e.clientX - currentX;
            initialY = e.clientY - currentY;
            
            this.elements.header.style.cursor = 'grabbing';
            this.elements.window.style.cursor = 'grabbing';
            this.elements.window.classList.add('dragging');
            console.log('[DRAG] Начало перемещения окна');
        });

        document.addEventListener('mousemove', (e) => {
            if (!isDragging || !this.isOpen || this.isDockedMode()) return;

            currentX = e.clientX - initialX;
            currentY = e.clientY - initialY;

            // Ограничиваем перемещение в пределах окна
            const windowRect = this.elements.window.getBoundingClientRect();
            const windowWidth = windowRect.width;
            const windowHeight = windowRect.height;
            
            // Не позволяем окну выйти за границы экрана
            const maxX = window.innerWidth - windowWidth / 2;
            const minX = -windowWidth / 2;
            const maxY = window.innerHeight - windowHeight / 2;
            const minY = -windowHeight / 2;

            currentX = Math.max(minX, Math.min(currentX, maxX));
            currentY = Math.max(minY, Math.min(currentY, maxY));

            this.updateWindowPosition(currentX, currentY);
        });

        document.addEventListener('mouseup', () => {
            if (isDragging) {
                if (this.isDockedMode()) {
                    isDragging = false;
                    return;
                }
                isDragging = false;
                this.elements.header.style.cursor = 'move';
                this.elements.window.style.cursor = 'auto';
                this.elements.window.classList.remove('dragging');
                this.savePosition(currentX, currentY);
                console.log('[DRAG] Перемещение завершено, позиция сохранена');
            }
        });
    }

    updateWindowPosition(x, y) {
        /**
         * Обновляет позицию окна
         */
        if (!this.elements.window || this.isDockedMode()) return;
        this.elements.window.style.left = '50%';
        this.elements.window.style.top = '50%';
        this.elements.window.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
    }

    open() {
        if (this.isDockedMode()) {
            this.isOpen = true;
            this.initializeRuntime();
            this.scrollToBottom();
            setTimeout(() => this.elements.input?.focus(), 50);
            return;
        }
        if (this.isOpen) return;
        this.isOpen = true;
        this.elements.overlay?.classList.add('show');
        this.setPositionFromStorage();
        setTimeout(() => this.elements.input?.focus(), 200);
        this.scrollToBottom();
        this.initializeRuntime();
    }

    close() {
        if (this.isDockedMode()) {
            this.isOpen = true;
            return;
        }
        if (!this.isOpen) return;
        this.isOpen = false;
        this.elements.overlay?.classList.remove('show');
        this.savePosition();
    }

    setPositionFromStorage() {
        if (this.isDockedMode()) return;
        if (window.AppStorage && this.elements.window) {
            const pos = window.AppStorage.getChatPosition?.() || { x: 0, y: 0 };
            this.setPosition(pos.x, pos.y);
        }
    }

    setPosition(x = 0, y = 0) {
        if (this.isDockedMode()) {
            this.position = { x: 0, y: 0 };
            return;
        }
        if (!this.elements.window) return;
        this.elements.window.style.left = '50%';
        this.elements.window.style.top = '50%';
        this.elements.window.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
        this.position = { x, y };
    }

    savePosition(x = 0, y = 0) {
        if (this.isDockedMode()) return;
        const pos = x !== undefined && y !== undefined ? { x, y } : (this.position || { x: 0, y: 0 });
        if (window.AppStorage) window.AppStorage.setChatPosition?.(pos);
    }

    loadPosition() {
        // noop: position handled when opening
    }

    sendMessage() {
        const text = this.elements.input?.value?.trim();
        if (!text) return;
        if (this.modelStatus !== 'ready') {
            this.addMessage('Модель ещё загружается. Дождитесь статуса "готова".', 'system');
            this.startModelStatusPolling();
            return;
        }
        this.addMessage(text, 'user');
        this.elements.input.value = '';
        if (window.DataProcessor?.handleParameterReply?.(text)) {
            return;
        }
        this.showTyping();
        this.sendMessageToServer(text);
    }

    sendMessageToServer(text) {
        // Timeout для предотвращения зависания индикатора
        const controller = new AbortController();
        const timeoutId = setTimeout(() => {
            controller.abort();
            console.error('[TIMEOUT] Запрос превысил 60 секунд');
        }, 60000); // 60 секунд

        fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: text }),
            signal: controller.signal
        })
        .then(async r => {
            clearTimeout(timeoutId);
            const rawText = await r.text();
            let payload = {};
            if (rawText) {
                try {
                    payload = JSON.parse(rawText);
                } catch (e) {
                    payload = { status: 'error', message: `Сервер вернул не-JSON ответ: ${rawText.slice(0, 180)}` };
                }
            }
            if (!r.ok) {
                const message = payload.message || `HTTP ${r.status}: ${r.statusText}`;
                throw new Error(message);
            }
            return payload;
        })
        .then(res => {
            this.hideTyping();  // ✅ ВСЕГДА убирается
            if (res.status === 'ok') {
                this.setModelStatus('ready');
                this.stopModelStatusPolling();
                const generatedCode = res.response || 'Пустой ответ от модели';
                this.addMessage(generatedCode, 'system');
                // Отображаем сгенерированный код в textarea
                this.displayCodeInTextarea(generatedCode);
            } else if (res.status === 'initializing') {
                this.setModelStatus('initializing', res.message || 'Модель инициализируется...');
                this.startModelStatusPolling();
                this.addMessage('Инициализация: ' + (res.message || 'Модель инициализируется. Подождите несколько минут и попробуйте снова.'), 'system');
            } else if (res.status === 'not_ready') {
                this.setModelStatus('not_ready', res.message || 'Модель не готова');
                this.startModelStatusPolling();
                this.addMessage('Предупреждение: ' + (res.message || 'Модель не готова. Попробуйте повторить инициализацию.'), 'system');
            } else if (res.status === 'error') {
                this.setModelStatus('error', res.message || res.error || 'Ошибка на сервере');
                this.addMessage('Ошибка: ' + (res.message || res.error || 'Произошла ошибка на сервере'), 'system');
            } else {
                this.addMessage('Неожиданный ответ сервера: ' + JSON.stringify(res), 'system');
            }
        })
        .catch(err => {
            clearTimeout(timeoutId);
            this.hideTyping();  // ✅ ВСЕГДА убирается при ошибке
            console.error('Chat error', err);
            
            if (err.name === 'AbortError') {
                this.addMessage('Превышено время ожидания (60 сек). Модель может быть перегружена или не инициализирована. Попробуйте еще раз через минуту.', 'system');
            } else if (err.message.includes('HTTP')) {
                this.addMessage('Ошибка сервера: ' + err.message, 'system');
            } else {
                this.addMessage('Ошибка при обращении к серверу: ' + (err.message || err), 'system');
            }
        });
    }

    initModel() {
        fetch('/api/init', { method: 'POST' })
            .then(r => r.json())
            .then(data => {
                if (data.status === 'initializing') {
                    this.setModelStatus('initializing', data.message || 'Модель инициализируется...');
                    this.startModelStatusPolling();
                    this.addMessage(data.message || 'Модель инициализируется на сервере. Подождите несколько минут.', 'system');
                } else if (data.status === 'ready') {
                    this.setModelStatus('ready');
                    this.stopModelStatusPolling();
                    this.addMessage(data.message || 'Модель готова к общению.', 'system');
                } else if (data.status === 'error') {
                    this.setModelStatus('error', data.message || 'Ошибка инициализации модели');
                    this.stopModelStatusPolling();
                    this.addMessage(data.message || 'Ошибка инициализации модели', 'system');
                }
            }).catch(err => {
                console.warn('init error', err);
                this.setModelStatus('error', 'Ошибка запуска инициализации модели');
                this.addMessage('Ошибка при запуске инициализации: ' + (err.message || err), 'system');
            });
    }

    showTyping() {
        if (!this.elements.messages) return;
        const el = document.createElement('div');
        el.className = 'message system-message typing-indicator';
        el.innerHTML = `<div class="message-avatar">AI</div><div class="message-content"><p>Печатает...</p><span class="message-time">Сейчас</span></div>`;
        this.elements.messages.appendChild(el);
        this.scrollToBottom();
    }

    hideTyping() {
        const t = this.elements.messages?.querySelector('.typing-indicator');
        if (t) t.remove();
    }

    scrollToBottom() {
        if (this.elements.messages) this.elements.messages.scrollTop = this.elements.messages.scrollHeight;
    }

    loadMessages() {
        if (window.AppStorage) {
            this.messages = window.AppStorage.get('chatMessages', []) || [];
            this.messages.forEach(m => this.renderMessage(m));
            this.scrollToBottom();
        }
    }

    saveMessages() {
        if (window.AppStorage) window.AppStorage.set('chatMessages', this.messages.slice(-100));
    }

    addMessage(text, role = 'system') {
        const msg = { role, text, time: Date.now() };
        this.messages.push(msg);
        this.renderMessage(msg);
        this.saveMessages();
    }

    renderMessage(msg) {
        if (!this.elements.messages) return;
        const wrapper = document.createElement('div');
        wrapper.className = `message ${msg.role === 'user' ? 'user-message' : 'system-message'}`;
        const avatar = msg.role === 'user' ? 'OP' : 'AI';
        const timestamp = this.formatTimestamp(msg.time);
        wrapper.innerHTML = `<div class="message-avatar">${avatar}</div><div class="message-content"><p>${this.formatMessage(msg.text)}</p><span class="message-time">${timestamp}</span></div>`;
        this.elements.messages.appendChild(wrapper);
        this.scrollToBottom();
    }

    formatTimestamp(time) {
        if (!time) return 'Сейчас';
        try {
            return new Date(time).toLocaleTimeString('ru-RU', {
                hour: '2-digit',
                minute: '2-digit'
            });
        } catch (error) {
            return 'Сейчас';
        }
    }

    formatMessage(text) {
        if (!text) return '';
        return String(text)
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.*?)\*/g, '<em>$1</em>')
            .replace(/`(.*?)`/g, '<code>$1</code>')
            .replace(/\n/g, '<br>');
    }

    clearHistory() {
        console.log('[DEBUG] Инициирована очистка истории...');
        
        if (!confirm('Вы уверены, что хотите очистить историю диалога? Это действие нельзя отменить.')) {
            console.log('[DEBUG] Очистка отменена пользователем');
            return;
        }
        
        console.log('[DEBUG] Отправка запроса на сервер /api/clear');
        
        // Очищаем историю на сервере
        fetch('/api/clear', { method: 'POST' })
            .then(r => {
                console.log('[DEBUG] Ответ сервера:', r.status, r.statusText);
                if (!r.ok) {
                    throw new Error(`HTTP ${r.status}: ${r.statusText}`);
                }
                return r.json();
            })
            .then(res => {
                console.log('[DEBUG] Распарсенный JSON ответ:', res);
                if (res.status === 'ok') {
                    // Очищаем локальное отображение
                    this.messages = [];
                    if (this.elements.messages) {
                        this.elements.messages.innerHTML = '';
                    }
                    this.addMessage('История диалога очищена', 'system');
                    this.saveMessages();
                    console.log('[SUCCESS] История успешно очищена на сервере и клиенте');
                } else {
                    const errorMsg = res.message || 'Ошибка при очистке истории';
                    this.addMessage(errorMsg, 'system');
                    console.error('[ERROR] Ошибка очистки истории:', res);
                }
            })
            .catch(err => {
                console.error('[ERROR] Ошибка при запросе очистки:', err);
                // Даже если сервер недоступен, очищаем локальный чат, чтобы UX не ломался.
                this.messages = [];
                if (this.elements.messages) {
                    this.elements.messages.innerHTML = '';
                }
                const errorMsg = 'История очищена локально. Сервер: ' + (err.message || err);
                this.addMessage(errorMsg, 'system');
            });
    }

    displayCodeInTextarea(code) {
        /**
         * Отображает сгенерированный код в textarea #inputData
         * и прокручивает страницу к этому элементу
         */
        const textarea = document.getElementById('inputData');
        if (textarea) {
            textarea.value = code;
            // Прокручиваем к textarea чтобы пользователь увидел результат
            textarea.scrollIntoView({ behavior: 'smooth', block: 'center' });
            console.log('[SUCCESS] Код отображен в textarea #inputData');
        } else {
            console.warn('[WARNING] Элемент #inputData не найден');
        }
    }

    setupSpeechRecognition() {
        /**
         * Настраивает модуль распознавания речи для интеграции с чатом
         */
        if (!window.SpeechRecognitionModule) {
            console.warn('[CHAT] Модуль распознавания речи не доступен');
            return;
        }

        const speechModule = window.SpeechRecognitionModule;
        
        // Устанавливаем элементы UI для модуля
        speechModule.button = this.elements.voiceBtn;
        speechModule.statusDisplay = this.elements.voiceStatus;

        // Переопределяем callback для завершённого распознавания
        speechModule.onTranscriptComplete = (text) => {
            console.log('[CHAT] Распознанный текст (онлайн):', text);
            if (this.elements.input) {
                this.elements.input.value = text;
                this.elements.input.focus();
            }
        };
    }

    setupOfflineAudioRecorder() {
        /**
         * Настраивает модуль офлайн-распознавания для интеграции с чатом
         */
        if (!window.OfflineAudioRecorder) {
            console.warn('[CHAT] Модуль офлайн-записи не доступен');
            return;
        }

        const audioRecorder = window.OfflineAudioRecorder;
        
        // Устанавливаем элементы UI для модуля
        audioRecorder.button = this.elements.voiceBtn;
        audioRecorder.statusDisplay = this.elements.voiceStatus;

        // Переопределяем callback для завершённого распознавания
        audioRecorder.onTranscriptComplete = (text) => {
            console.log('[CHAT] Распознанный текст (офлайн):', text);
            if (this.elements.input) {
                this.elements.input.value = text;
                this.elements.input.focus();
            }
        };
    }

    toggleAudioMode() {
        /**
         * Переключает между онлайн (Web Speech API) и офлайн (Whisper) режимами
         */
        if (this.audioMode === 'online') {
            this.audioMode = 'offline';
            this.addMessage('📡 Режим: Офлайн (Whisper на сервере) - проверяю готовность...', 'system');
            
            // Проверяем статус модели
            this.checkAudioProcessorStatus();
            
            if (this.elements.audioModeToggle) {
                const icon = this.elements.audioModeToggle.querySelector('.mode-icon');
                if (icon) icon.textContent = 'OFF';
                this.elements.audioModeToggle.title = 'Переключиться на онлайн (Web Speech API)';
            }
        } else {
            this.audioMode = 'online';
            this.addMessage('Режим аудио: онлайн (Web Speech API)', 'system');
            if (this.elements.audioModeToggle) {
                const icon = this.elements.audioModeToggle.querySelector('.mode-icon');
                if (icon) icon.textContent = 'WEB';
                this.elements.audioModeToggle.title = 'Переключиться на офлайн (Whisper)';
            }
        }
        console.log('[CHAT] Режим аудио изменён на:', this.audioMode);
    }

    checkAudioProcessorStatus() {
        /**
         * Проверяет статус обработчика аудио
         */
        fetch('/api/audio-status')
            .then(r => r.json())
            .then(data => {
                console.log('[CHAT] Статус аудиопроцессора:', data);
                
                if (data.status === 'initializing') {
                    const msg = data.details ? 
                        `Инициализация: ${data.message}\nДетали: ${data.details}` : 
                        `Инициализация: ${data.message}`;
                    this.addMessage(msg, 'system');
                    console.log('[CHAT] Модель загружается:', data.message);
                } else if (data.status === 'ready') {
                    this.addMessage('Модель Whisper готова к распознаванию речи.', 'system');
                    console.log('[CHAT] Модель готова');
                } else if (data.status === 'error') {
                    let errorMsg = `Ошибка: ${data.message}`;
                    if (data.details) {
                        errorMsg += `\nДетали: ${data.details}`;
                    }
                    this.addMessage(errorMsg, 'system');
                    console.error('[CHAT] Ошибка модели:', data);
                } else if (data.status === 'not_initialized') {
                    this.addMessage('Обработчик не инициализирован. Пожалуйста, перезагрузите страницу.', 'system');
                    console.warn('[CHAT] Обработчик не инициализирован');
                }
            })
            .catch(err => {
                console.warn('[CHAT] Ошибка при проверке статуса:', err);
                this.addMessage('Ошибка при проверке статуса аудио. Проверьте консоль браузера.', 'system');
            });
    }

    toggleVoiceInput() {
        /**
         * Переключает режим голосового ввода (в зависимости от текущего режима)
         */
        if (this.audioMode === 'online') {
            // Онлайн режим - используем Web Speech API
            if (!window.SpeechRecognitionModule) {
                alert('Распознавание речи не поддерживается вашим браузером.\nПожалуйста, используйте Chrome, Edge или Opera.');
                return;
            }

            const speechModule = window.SpeechRecognitionModule;
            
            if (speechModule.isListening) {
                speechModule.stopListening();
                console.log('[CHAT] Прерывание распознавания (онлайн)');
            } else {
                console.log('[CHAT] Начало распознавания речи (онлайн)...');
                
                if (!speechModule.recognition) {
                    alert('Распознавание речи не инициализировано');
                    return;
                }
                
                speechModule.startListening();
            }
        } else {
            // Офлайн режим - используем локальную запись
            if (!window.OfflineAudioRecorder) {
                alert('Запись аудио не поддерживается вашим браузером');
                return;
            }

            const audioRecorder = window.OfflineAudioRecorder;
            
            if (!audioRecorder.isSupported) {
                alert('Ваш браузер не поддерживает запись аудио.\nПожалуйста, используйте Chrome, Edge или Opera.');
                return;
            }
            
            if (audioRecorder.isRecording) {
                audioRecorder.stopRecording();
                console.log('[CHAT] Остановка записи (офлайн)');
            } else {
                console.log('[CHAT] Начало записи аудио (офлайн)...');
                audioRecorder.startRecording();
            }
        }
    }


    setupResponses() { this.responses = { default: ['Я готов помочь.'] }; }

    generateResponse(message) { return this.getRandomResponse('default'); }

    getRandomResponse(category) { const arr = this.responses[category] || this.responses.default; return arr[Math.floor(Math.random()*arr.length)]; }
}

window.ChatSystem = new ChatSystem();

// minimal styles for typing indicator
const chatStyles = `
.typing-indicator { opacity: 0.8; }
.typing-indicator .message-content p::after { content: ''; display:inline-block; width:6px; height:6px; border-radius:50%; background:currentColor; margin-left:6px; animation:dot 1s infinite; }
@keyframes dot { 0%,60%,100% { transform:translateY(0); opacity:0.4 } 30% { transform:translateY(-6px); opacity:1 } }
`;
const chatStyleSheet = document.createElement('style');
chatStyleSheet.textContent = chatStyles;
document.head.appendChild(chatStyleSheet);



/* ===== FILE: history.js ===== */

/**
 * Система истории запросов (simplified stub)
 */

class HistorySystem {
    constructor() {
        this.currentFilter = 'day';
        this.isTableVisible = false;
        this.elements = {
            table: null,
            tableBody: null,
            closeBtn: null,
            filterBtns: null
        };
        
        this.init();
    }
    
    // Инициализация системы истории
    init() {
        this.bindElements();
        this.bindEvents();
        this.loadFilter();
    }
    
    // Привязка элементов DOM
    bindElements() {
        this.elements.table = document.getElementById('historyTable');
        this.elements.tableBody = document.getElementById('historyTableBody');
        this.elements.closeBtn = document.getElementById('closeHistoryBtn');
        this.elements.filterBtns = document.querySelectorAll('input[name="historyFilter"]');
    }
    
    // Привязка событий
    bindEvents() {
        // Фильтры истории
        this.elements.filterBtns.forEach(btn => {
            btn.addEventListener('change', (e) => {
                if (e.target.checked) {
                    this.setFilter(e.target.value);
                }
            });
        });
        
        // Закрытие таблицы
        if (this.elements.closeBtn) {
            this.elements.closeBtn.addEventListener('click', () => {
                this.hideTable();
            });
        }
    }
    
    setFilter(filter) {
        this.currentFilter = filter;
        this.saveFilter();
    }
    
    hideTable() {
        if (this.elements.table) {
            this.elements.table.classList.remove('show');
            this.isTableVisible = false;
        }
    }
    
    addRecord(type, input, output, status = 'Успешно', error = null, duration = null) {
        if (!window.AppStorage) return;
        const record = { type, input, output, status, error, duration };
        window.AppStorage.addHistoryItem(record);
    }
    
    saveFilter() {
        if (window.AppStorage) {
            window.AppStorage.setSetting('historyFilter', this.currentFilter);
        }
    }
    
    loadFilter() {
        if (window.AppStorage) {
            const saved = window.AppStorage.getSetting('historyFilter', 'day');
            this.currentFilter = saved;
            const filterBtn = document.querySelector(`input[name="historyFilter"][value="${saved}"]`);
            if (filterBtn) {
                filterBtn.checked = true;
            }
        }
    }
}

// Создаем глобальный экземпляр
window.HistorySystem = new HistorySystem();



/* ===== FILE: dataProcessor.js ===== */

/**
 * Система обработки географических данных (simplified stub)
 */

class DataProcessor {
    constructor() {
        this.currentData = null;
        this.currentType = null;
        this.isProcessing = false;
        this.pendingParams = null;
        this.pendingQueue = [];
        this.isAwaitingParam = false;
        this.currentParam = null;
        
        this.elements = {
            inputData: null,
            outputData: null,
            dataType: null,
            processBtn: null,
            loadBtn: null,
            fileInput: null
        };
        
        this.init();
    }
    
    // Инициализация процессора данных
    init() {
        this.bindElements();
        this.bindEvents();
        this.loadLastData();
    }
    
    // Привязка элементов DOM
    bindElements() {
        this.elements.inputData = document.getElementById('inputData');
        this.elements.outputData = document.getElementById('outputData');
        this.elements.dataType = document.getElementById('dataType');
        this.elements.processBtn = document.getElementById('processBtn');
        this.elements.loadBtn = document.getElementById('loadBtn');
        this.elements.fileInput = document.getElementById('fileInput');
    }
    
    // Привязка событий
    bindEvents() {
        // Загрузка файла
        if (this.elements.loadBtn) {
            this.elements.loadBtn.addEventListener('click', () => {
                this.elements.fileInput?.click();
            });
        }
        
        if (this.elements.fileInput) {
            this.elements.fileInput.addEventListener('change', (e) => {
                this.handleFileLoad(e);
            });
        }
        
        // Обработка данных
        if (this.elements.processBtn) {
            this.elements.processBtn.addEventListener('click', () => {
                this.processData();
            });
        }
        
        // Изменение типа данных
        if (this.elements.dataType) {
            this.elements.dataType.addEventListener('change', (e) => {
                this.currentType = e.target.value;
                this.updateProcessButton();
            });
        }
    }
    
    handleFileLoad(event) {
        console.log('File selected:', event.target.files[0]);
    }
    
    processData() {
        if (!this.elements.inputData || !this.elements.inputData.value.trim()) {
            if (window.Notifications) {
                window.Notifications.error('Ошибка: поле для кода пусто');
            }
            console.warn('Input data is empty');
            return;
        }

        this.isProcessing = true;

        const code = this.elements.inputData.value;
        const machineType = this.elements.dataType?.value || 'mmt-3500';

        console.log('[DataProcessor] Начало трансляции кода', { codeLength: code.length, machineType });

        // Сохраняем текущий код для повторной трансляции если нужны параметры
        this.currentCode = code;
        this.currentMachine = machineType;

        this.sendTranslateRequest(code, machineType);
    }

    sendTranslateRequest(code, machine, parameters = null) {
        /**
         * Отправляет запрос на трансляцию
         * При необходимости повторно отправляет с параметрами
         */
        const body = {
            code: code,
            machine: machine
        };
        
        if (parameters) {
            body.parameters = parameters;
        }

        fetch('/api/translate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        })
        .then(r => {
            if (!r.ok) {
                throw new Error(`HTTP ${r.status}: ${r.statusText}`);
            }
            return r.json();
        })
        .then(res => {
            console.log('[DataProcessor] Ответ сервера:', res);

            if (res.status === 'ok' && res.result) {
                // Трансляция успешно завершена
                if (this.elements.outputData) {
                    this.elements.outputData.value = res.result;
                    console.log('[DataProcessor] Результат записан в outputData');
                }

                if (window.Notifications) {
                    window.Notifications.success('Трансляция успешно завершена');
                }

                // Показываем результат в диалоговом окне
                if (window.ChatSystem) {
                    window.ChatSystem.addMessage(`Трансляция завершена:\n\n${res.result.substring(0, 200)}${res.result.length > 200 ? '...' : ''}`, 'system');
                }

            } else if (res.status === 'missing_parameters') {
                // Требуются параметры
                console.log('[DataProcessor] Требуются параметры:', res.parameters);
                
                if (window.ChatSystem) {
                    window.ChatSystem.addMessage('Для трансляции требуются дополнительные параметры:', 'system');
                    this.startMissingParameters(res.parameters);
                }

            } else if (res.status === 'error') {
                const errorMsg = res.message || 'Ошибка при трансляции кода';
                console.error('[DataProcessor] Ошибка трансляции:', errorMsg);

                if (this.elements.outputData) {
                    this.elements.outputData.value = `[ОШИБКА]\n${errorMsg}`;
                }

                if (window.Notifications) {
                    window.Notifications.error(errorMsg);
                }

                if (window.ChatSystem) {
                    window.ChatSystem.addMessage(`Ошибка трансляции: ${errorMsg}`, 'system');
                }
            } else {
                throw new Error('Неожиданный формат ответа сервера');
            }
        })
        .catch(err => {
            console.error('[DataProcessor] Ошибка запроса:', err);

            const errorMsg = `Ошибка при трансляции: ${err.message || err}`;
            if (this.elements.outputData) {
                this.elements.outputData.value = `[ОШИБКА]\n${errorMsg}`;
            }

            if (window.Notifications) {
                window.Notifications.error(errorMsg);
            }

            if (window.ChatSystem) {
                window.ChatSystem.addMessage(`Ошибка: ${errorMsg}`, 'system');
            }
        })
        .finally(() => {
            this.isProcessing = false;
        });
    }

    startMissingParameters(parametersObj) {
        /**
         * Инициализирует последовательный опрос параметров
         */
        if (!window.ChatSystem) return;

        // Открываем диалоговое окно если оно закрыто
        if (!window.ChatSystem.isOpen) {
            window.ChatSystem.open();
        }

        this.pendingParams = {};
        this.pendingQueue = [];

        for (const [cmdName, params] of Object.entries(parametersObj)) {
            for (const paramName of Object.keys(params)) {
                this.pendingQueue.push({ cmdName, paramName });
            }
        }

        this.promptNextParameter();
    }

    promptNextParameter() {
        /**
         * Показывает следующий параметр из очереди
         */
        if (!window.ChatSystem) return;

        const nextItem = this.pendingQueue.shift();
        if (!nextItem) {
            const params = this.pendingParams || {};
            this.pendingParams = null;
            this.isAwaitingParam = false;
            this.currentParam = null;
            this.sendTranslateRequest(this.currentCode, this.currentMachine, params);
            return;
        }

        window.ChatSystem.addMessage(`Введите параметр ${nextItem.paramName} для команды ${nextItem.cmdName}:`, 'system');

        this.isAwaitingParam = true;
        this.currentParam = nextItem;

        if (window.ChatSystem.elements.input) {
            window.ChatSystem.elements.input.placeholder = `Введите ${nextItem.paramName}...`;
            window.ChatSystem.elements.input.focus();
        }
    }

    handleParameterReply(text) {
        /**
         * Обрабатывает ответ пользователя на запрос параметра
         */
        if (!this.isAwaitingParam || !this.currentParam) {
            return false;
        }

        const value = String(text).trim();
        if (!value) {
            if (window.Notifications) {
                window.Notifications.error('Введите значение параметра');
            }
            return true;
        }

        const { cmdName, paramName } = this.currentParam;
        if (!this.pendingParams[cmdName]) {
            this.pendingParams[cmdName] = {};
        }
        this.pendingParams[cmdName][paramName] = value;

        this.currentParam = null;
        this.promptNextParameter();
        return true;
    }

    
    updateProcessButton() {
        if (!this.elements.processBtn) return;
        // Кнопка Транслировать всегда активна
        this.elements.processBtn.disabled = false;
    }
    
    loadLastData() {
        if (!window.AppStorage) return;
        const lastData = window.AppStorage.getLastData();
        if (lastData && lastData.data) {
            this.currentData = lastData.data;
            this.currentType = lastData.type;
            if (this.elements.dataType && lastData.type) {
                this.elements.dataType.value = lastData.type;
            }
            this.updateProcessButton();
        }
    }
}

// Создаем глобальный экземпляр
window.DataProcessor = new DataProcessor();



/* ===== FILE: map.js ===== */

// Map initialization and management
let map = null;
let markers = [];
let polyline = null;
let distanceLabels = [];

// (content copied from existing js/map.js)
// Calculate distance between two points using Haversine formula
function calculateDistance(lat1, lng1, lat2, lng2) {
    const R = 6371; // Earth's radius in kilometers
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = 
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;
    return distance; // in kilometers
}

function formatDistance(km) {
    if (km < 1) {
        return (km * 1000).toFixed(0) + ' м';
    }
    return km.toFixed(2) + ' км';
}

function initializeMap() {
    if (typeof L === 'undefined') {
        console.error('Leaflet library not loaded');
        return;
    }
    const mapContainer = document.getElementById('map');
    if (!mapContainer) {
        console.error('Map container not found');
        return;
    }
    mapContainer.style.width = '100%';
    mapContainer.style.height = '100%';
    mapContainer.style.minHeight = '500px';
    mapContainer.style.position = 'relative';

    try {
        map = L.map('map', { zoomControl: true, attributionControl: true }).setView([30, 0], 2);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors', maxZoom: 19 }).addTo(map);
    } catch (error) { console.error('Error initializing map:', error); return; }

    map.on('click', function(e) { addMarker(e.latlng.lat, e.latlng.lng); });
    map.on('contextmenu', function(e) { L.DomEvent.preventDefault(e); removeMarkerAtPoint(e.latlng); });
    map.on('mousemove', function(e) { const coordinatesElement = document.getElementById('coordinates'); if (coordinatesElement) coordinatesElement.innerText = `${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}`; });

    const coordsInput = document.getElementById('coords-input');
    const addMarkerBtn = document.getElementById('add-marker-btn');
    const saveMapBtn = document.getElementById('saveMapBtn');

    if (coordsInput) coordsInput.addEventListener('keypress', function(event) { if (event.key === 'Enter') addMarkerFromInput(); });
    if (coordsInput) coordsInput.addEventListener('click', function(event){ event.stopPropagation(); });
    if (addMarkerBtn) addMarkerBtn.addEventListener('click', function(event){ event.stopPropagation(); addMarkerFromInput(); });
    if (saveMapBtn) saveMapBtn.addEventListener('click', saveMapData);
}

function addMarker(lat, lng) {
    // Используем встроенную иконку Leaflet или создаем собственную с divIcon
    const markerIcon = L.divIcon({ 
        className: 'marker-number',
        html: `<div class="marker-number">${markers.length + 1}</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 24],
        popupAnchor: [0, -24]
    });
    
    const marker = L.marker([lat, lng], { icon: markerIcon, draggable: true }).addTo(map);
    markers.push(marker);
    marker.on('dragend', function() { updatePolyline(); updateDistanceLabels(); });
    marker.on('click', function(e){ L.DomEvent.stopPropagation(e); removeMarker(marker); });
    marker.on('contextmenu', function(e){ L.DomEvent.preventDefault(e); L.DomEvent.stopPropagation(e); removeMarker(marker); });
    updatePolyline(); updateDistanceLabels(); updateMarkersCount();
}

function removeMarker(marker) { map.removeLayer(marker); markers = markers.filter(m => m !== marker); updatePolyline(); updateDistanceLabels(); updateMarkersCount(); }

function removeMarkerAtPoint(latlng) {
    let closestMarker = null; let closestDistance = Infinity;
    markers.forEach(marker => { const markerLatLng = marker.getLatLng(); const distance = latlng.distanceTo(markerLatLng); if (distance < closestDistance && distance < 50) { closestDistance = distance; closestMarker = marker; } });
    if (closestMarker) removeMarker(closestMarker);
}

function updatePolyline() { if (polyline) map.removeLayer(polyline); const latLngs = markers.map(m => m.getLatLng()); if (latLngs.length > 1) polyline = L.polyline(latLngs, { color: '#f8fafc', weight: 3, opacity: 0.88 }).addTo(map); }

function updateDistanceLabels() {
    distanceLabels.forEach(label => { if (label && label.remove) label.remove(); }); distanceLabels = [];
    const latLngs = markers.map(marker => marker.getLatLng());
    for (let i = 0; i < latLngs.length; i++) {
        const point = latLngs[i];
        const coordsText = `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`;
        const coordsLabel = L.marker([point.lat, point.lng], {
            icon: L.divIcon({
                className: 'distance-label',
                html: `<div class="distance-popup">${coordsText}</div>`,
                iconSize: [108, 30],
                iconAnchor: [54, -8]
            }),
            interactive: false
        }).addTo(map);
        distanceLabels.push(coordsLabel);
    }
    try {
        const lastDistEl = document.getElementById('lastDistances');
        if (lastDistEl) {
            if (latLngs.length === 0) lastDistEl.textContent = '—';
            else {
                const texts = latLngs.map((point, idx) => `${idx + 1}: ${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`);
                lastDistEl.textContent = texts.join('\n');
            }
        }
    } catch (e) { console.warn('Ошибка обновления координат точек', e); }
}

function updateMarkersCount() { try { const el = document.getElementById('markersCount'); if (el) el.textContent = String(markers.length); } catch (e) {} }

function addMarkerFromInput() { const input = document.getElementById('coords-input'); const coords = input.value.trim().split(','); if (coords.length === 2) { const lat = parseFloat(coords[0].trim()); const lng = parseFloat(coords[1].trim()); if (!isNaN(lat) && !isNaN(lng)) { addMarker(lat, lng); input.value = ''; } else { alert('Некорректные координаты. Введите широту и долготу через запятую.'); } } else { alert('Некорректный формат. Введите широту и долготу через запятую.'); } }

function getCoordinates() { return markers.map(marker => { const latLng = marker.getLatLng(); return { lat: latLng.lat, lng: latLng.lng }; }); }

function saveMapData() { const coordinates = getCoordinates(); const mapData = { markers: coordinates, timestamp: new Date().toISOString() }; localStorage.setItem('mapData', JSON.stringify(mapData)); if (window.showNotification) window.showNotification('Координаты маршрута сохранены', 'success'); else alert('Координаты маршрута сохранены'); }

function loadMapData() { /* auto-load disabled */ }

document.addEventListener('DOMContentLoaded', function() { setTimeout(function(){ initializeMap(); loadMapData(); }, 100); });




/* ===== FILE: training.js ===== */

class TrainingManager {
    constructor() {
        this.elements = {};
        this.selectedFile = null;
        this.pollTimer = null;
        this.currentStatus = 'idle';
        this.init();
    }

    init() {
        this.bindElements();
        this.bindEvents();
        this.refreshStatus();
        this.startPolling();
    }

    bindElements() {
        this.elements.openBtn = document.getElementById('trainingBtn');
        this.elements.openBtnLabel = document.getElementById('trainingBtnLabel');
        this.elements.modal = document.getElementById('trainingModal');
        this.elements.closeBtn = document.getElementById('closeTrainingBtn');
        this.elements.statusBox = document.getElementById('trainingStatusBox');
        this.elements.startBtn = document.getElementById('startTrainingBtn');
        this.elements.fileInput = document.getElementById('trainingFileInput');
        this.elements.fileSelectBtn = document.getElementById('trainingFileSelectBtn');
        this.elements.fileName = document.getElementById('trainingFileName');
        this.elements.filePanel = document.getElementById('trainingFilePanel');
        this.elements.autoMode = document.getElementById('trainingModeAuto');
        this.elements.manualMode = document.getElementById('trainingModeManual');
        this.elements.autoTrainingFileLabel = document.getElementById('autoTrainingFileLabel');
        this.elements.progressLabel = document.getElementById('trainingProgressLabel');
        this.elements.progressPercent = document.getElementById('trainingProgressPercent');
        this.elements.progressFill = document.getElementById('trainingProgressFill');
        this.elements.progressDetails = document.getElementById('trainingProgressDetails');
    }

    bindEvents() {
        this.elements.openBtn?.addEventListener('click', () => this.openModal());
        this.elements.closeBtn?.addEventListener('click', () => this.closeModal());
        this.elements.modal?.addEventListener('click', (event) => {
            if (event.target === this.elements.modal) {
                this.closeModal();
            }
        });
        this.elements.fileSelectBtn?.addEventListener('click', () => this.elements.fileInput?.click());
        this.elements.fileInput?.addEventListener('change', (event) => this.handleFileSelected(event));
        this.elements.autoMode?.addEventListener('change', () => this.updateModeUi());
        this.elements.manualMode?.addEventListener('change', () => this.updateModeUi());
        this.elements.startBtn?.addEventListener('click', () => this.startTraining());
    }

    openModal() {
        this.elements.modal?.classList.add('show');
        this.refreshStatus();
        this.updateModeUi();
    }

    closeModal() {
        this.elements.modal?.classList.remove('show');
    }

    updateModeUi() {
        const manual = !!this.elements.manualMode?.checked;
        this.elements.filePanel?.classList.toggle('manual-active', manual);
    }

    handleFileSelected(event) {
        const file = event.target.files?.[0] || null;
        this.selectedFile = file;
        this.elements.fileName.textContent = file ? file.name : 'Файл не выбран';
    }

    async startTraining() {
        const manual = !!this.elements.manualMode?.checked;
        if (manual && !this.selectedFile) {
            window.Notifications?.error('Сначала выберите JSON-файл для дообучения');
            return;
        }

        const body = new FormData();
        body.append('mode', manual ? 'manual' : 'auto');
        if (manual && this.selectedFile) {
            body.append('dataset', this.selectedFile);
        }

        this.setBusyState(true);

        try {
            const response = await fetch('/api/training/start', {
                method: 'POST',
                body,
            });
            const result = await response.json();

            if (!response.ok || !['started', 'busy'].includes(result.status)) {
                throw new Error(result.message || 'Не удалось запустить дообучение');
            }

            this.applyTrainingState(result.training);
            window.Notifications?.success(
                result.status === 'busy'
                    ? 'Дообучение уже выполняется'
                    : 'Дообучение запущено'
            );
            this.startPolling(true);
        } catch (error) {
            window.Notifications?.error(error.message || 'Ошибка запуска дообучения');
        } finally {
            this.setBusyState(false);
        }
    }

    async refreshStatus() {
        try {
            const response = await fetch('/api/training/status');
            const result = await response.json();
            if (response.ok && result.training) {
                this.applyTrainingState(result.training);
            }
        } catch (error) {
            console.error('[TrainingManager] Ошибка получения статуса:', error);
        }
    }

    applyTrainingState(training) {
        if (!training) return;

        this.currentStatus = training.status || 'idle';
        const defaultDataset = training.default_dataset
            ? `Автофайл: ${this.getBaseName(training.default_dataset)}`
            : 'Автофайл не найден';
        if (this.elements.autoTrainingFileLabel) {
            this.elements.autoTrainingFileLabel.textContent = defaultDataset;
        }

        const parts = [];
        parts.push(this.getStatusText(training));
        if (training.dataset_name) {
            parts.push(`Датасет: ${training.dataset_name}`);
        }
        if (training.device_name) {
            parts.push(`Устройство: ${training.device_name}`);
        }
        if (training.error) {
            parts.push(`Ошибка: ${training.error}`);
        }

        if (this.elements.statusBox) {
            this.elements.statusBox.textContent = parts.join('\n');
            this.elements.statusBox.classList.toggle('is-error', this.currentStatus === 'error');
            this.elements.statusBox.classList.toggle('is-active', ['training', 'reloading'].includes(this.currentStatus));
        }

        if (this.elements.openBtnLabel) {
            this.elements.openBtnLabel.textContent = ['training', 'reloading'].includes(this.currentStatus)
                ? 'Обучается...'
                : 'Дообучение';
        }

        if (this.elements.openBtn) {
            this.elements.openBtn.classList.toggle('is-active', ['training', 'reloading'].includes(this.currentStatus));
        }

        if (this.elements.startBtn) {
            this.elements.startBtn.disabled = ['training', 'reloading'].includes(this.currentStatus);
        }

        this.updateProgress(training);
    }

    getStatusText(training) {
        switch (training.status) {
            case 'training':
                return training.message || 'Идет дообучение модели';
            case 'reloading':
                return training.message || 'Новая модель загружается';
            case 'completed':
                return training.message || 'Дообучение завершено';
            case 'error':
                return training.message || 'Дообучение завершилось с ошибкой';
            default:
                return training.message || 'Дообучение не запущено';
        }
    }

    updateProgress(training) {
        const progress = Math.max(0, Math.min(100, Number(training.progress || 0)));
        const progressLabel = this.getPhaseLabel(training);
        const details = [];

        if (training.current_step && training.total_steps) {
            details.push(`Шаги: ${training.current_step}/${training.total_steps}`);
        }
        if (training.dataset_size) {
            details.push(`Примеров: ${training.dataset_size}`);
        }
        if (training.device_name) {
            details.push(`Устройство: ${training.device_name}`);
        }
        if (training.cuda_available === false) {
            details.push('CUDA недоступна, используется CPU');
        }

        if (this.elements.progressLabel) {
            this.elements.progressLabel.textContent = progressLabel;
        }
        if (this.elements.progressPercent) {
            this.elements.progressPercent.textContent = `${progress}%`;
        }
        if (this.elements.progressFill) {
            this.elements.progressFill.style.width = `${progress}%`;
        }
        if (this.elements.progressDetails) {
            this.elements.progressDetails.textContent = details.join(' | ');
        }
    }

    getPhaseLabel(training) {
        switch (training.phase) {
            case 'preparing':
                return 'Подготовка';
            case 'loading_model':
                return 'Загрузка модели';
            case 'loading_dataset':
                return 'Загрузка датасета';
            case 'tokenizing':
                return 'Токенизация';
            case 'training':
                return 'Дообучение';
            case 'saving':
                return 'Сохранение модели';
            case 'reloading':
                return 'Переинициализация';
            case 'completed':
                return 'Завершено';
            case 'error':
                return 'Ошибка';
            default:
                return 'Ожидание запуска';
        }
    }

    getBaseName(filePath) {
        return String(filePath).split(/[\\/]/).pop();
    }

    setBusyState(isBusy) {
        if (!this.elements.startBtn) return;
        this.elements.startBtn.disabled = isBusy || ['training', 'reloading'].includes(this.currentStatus);
        this.elements.startBtn.classList.toggle('loading', isBusy);
    }

    startPolling(immediate = false) {
        if (this.pollTimer) {
            window.clearInterval(this.pollTimer);
        }

        if (immediate) {
            this.refreshStatus();
        }

        this.pollTimer = window.setInterval(() => {
            this.refreshStatus();
        }, ['training', 'reloading'].includes(this.currentStatus) ? 1500 : 5000);
    }
}

window.TrainingManager = new TrainingManager();




/* ===== FILE: app.js ===== */

/* main app.js copied into static/js */
// content copied from original project/js/app.js

// Очистить старые данные карты при загрузке
if (new URLSearchParams(window.location.search).get('clear') === 'true') {
    localStorage.removeItem('mapData');
    window.history.replaceState({}, document.title, window.location.pathname);
}

class GeoDataApp {
    constructor() {
        this.initialized = false;
        this.components = {};
        this.settings = {};
        this.init();
    }
    async init() {
        try {
            this.initTheme();
            this.initComponents();
            this.bindGlobalEvents();
            this.loadSettings();
            //this.showWelcomeMessage();
            this.initialized = true;
        } catch (error) {
            console.error('Ошибка инициализации приложения:', error);
            this.showCriticalError(error);
        }
    }
    initTheme() { if (window.Utils?.Theme) { window.Utils.Theme.init(); const themeToggle = document.getElementById('themeToggle'); if (themeToggle) themeToggle.addEventListener('click', () => { const newTheme = window.Utils.Theme.toggle(); this.onThemeChanged(newTheme); }); } }
    initComponents() { this.components = { storage: window.AppStorage, notifications: window.Notifications, chat: window.ChatSystem, history: window.HistorySystem, dataProcessor: window.DataProcessor }; Object.entries(this.components).forEach(([name, component]) => { if (!component) console.warn(`Компонент ${name} не загружен`); }); }
    bindGlobalEvents() { window.addEventListener('error', (event) => this.handleGlobalError(event.error)); window.addEventListener('unhandledrejection', (event) => this.handleGlobalError(event.reason)); this.bindHeaderButtons(); window.addEventListener('beforeunload', () => this.saveAppState()); window.addEventListener('resize', () => this.handleResize()); document.addEventListener('visibilitychange', () => this.handleVisibilityChange()); }
    bindHeaderButtons() { const helpBtn = document.getElementById('helpBtn'); if (helpBtn) helpBtn.addEventListener('click', () => this.showHelpModal()); const settingsBtn = document.getElementById('settingsBtn'); if (settingsBtn) settingsBtn.addEventListener('click', () => this.showSettingsModal()); const exportBtn = document.getElementById('exportBtn'); if (exportBtn) exportBtn.addEventListener('click', () => this.exportData()); }
    showHelpModal() { const modal = document.getElementById('helpModal'); if (modal) { modal.classList.add('show'); const closeBtn = document.getElementById('closeHelpBtn'); if (closeBtn) closeBtn.onclick = () => modal.classList.remove('show'); modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('show'); }; } }
    showSettingsModal() { const modal = document.getElementById('settingsModal'); if (modal) { this.loadSettingsToModal(); modal.classList.add('show'); const closeBtn = document.getElementById('closeSettingsBtn'); if (closeBtn) closeBtn.onclick = () => { this.saveSettingsFromModal(); modal.classList.remove('show'); }; modal.onclick = (e) => { if (e.target === modal) { this.saveSettingsFromModal(); modal.classList.remove('show'); } }; const clearHistoryBtn = document.getElementById('clearHistoryBtn'); if (clearHistoryBtn) clearHistoryBtn.onclick = () => this.clearAllHistory(); } }
    loadSettingsToModal() { const settings = this.components.storage?.getSettings() || {}; const autoSave = document.getElementById('autoSave'); if (autoSave) autoSave.checked = settings.autoSave !== false; const showNotifications = document.getElementById('showNotifications'); if (showNotifications) showNotifications.checked = settings.showNotifications !== false; const maxHistoryItems = document.getElementById('maxHistoryItems'); if (maxHistoryItems) maxHistoryItems.value = settings.maxHistoryItems || 100; }
    saveSettingsFromModal() { if (!this.components.storage) return; const settings = {}; const autoSave = document.getElementById('autoSave'); if (autoSave) settings.autoSave = autoSave.checked; const showNotifications = document.getElementById('showNotifications'); if (showNotifications) { settings.showNotifications = showNotifications.checked; if (this.components.notifications) this.components.notifications.setEnabled(showNotifications.checked); } const maxHistoryItems = document.getElementById('maxHistoryItems'); if (maxHistoryItems) { const value = parseInt(maxHistoryItems.value); if (!isNaN(value) && value >= 10 && value <= 1000) settings.maxHistoryItems = value; } this.components.storage.setSettings(settings); this.settings = { ...this.settings, ...settings }; if (this.components.notifications) this.components.notifications.success('Настройки сохранены'); }
    exportData() { if (!this.components.dataProcessor) return; if (this.components.notifications) { this.components.notifications.show('Выберите что экспортировать:', 'info', { title: 'Экспорт данных', persistent: true, actions: [ { text: 'Результат', type: 'primary', handler: () => { this.components.dataProcessor.exportResult(); } }, { text: 'История', type: 'secondary', handler: () => { if (this.components.history) this.components.history.exportHistory(); } }, { text: 'Все данные', type: 'secondary', handler: () => { this.exportAllData(); } } ] }); } }
    exportAllData() { if (!this.components.storage) return; try { const exportData = this.components.storage.export(); const timestamp = new Date().toISOString().split('T')[0]; const filename = `geodata_backup_${timestamp}.json`; if (window.Utils?.Files) { window.Utils.Files.download(JSON.stringify(exportData, null, 2), filename, 'application/json'); if (this.components.notifications) this.components.notifications.success('Все данные экспортированы'); } } catch (error) { console.error('Ошибка экспорта всех данных:', error); if (this.components.notifications) this.components.notifications.error('Ошибка при экспорте данных'); } }
    clearAllHistory() { if (!this.components.storage || !this.components.history) return; if (this.components.notifications) { this.components.notifications.confirm('Вы уверены, что хотите очистить всю историю и кэш? Это действие нельзя отменить.', () => { this.components.storage.clearHistory(); this.components.storage.clearCache(); if (this.components.chat) this.components.chat.clearHistory(); if (this.components.history.isTableVisible) this.components.history.renderTable(); this.components.notifications.success('Вся история очищена'); }); } }
    loadSettings() { if (this.components.storage) { this.settings = this.components.storage.getSettings(); if (this.components.notifications) this.components.notifications.setEnabled(this.settings.showNotifications !== false); } }
    saveAppState() { if (!this.components.storage) return; try { const state = { timestamp: Date.now(), theme: window.Utils?.Theme.get(), initialized: this.initialized }; this.components.storage.set('appState', state); } catch (error) { console.error('Ошибка сохранения состояния:', error); } }
    //showWelcomeMessage() { if (!this.components.notifications) return; const isFirstRun = !this.components.storage?.has('appState'); if (isFirstRun) { setTimeout(() => { this.components.notifications.show('Добро пожаловать в ГеоДата Анализатор! Загрузите файл с географическими данными для начала работы.', 'info', { title: 'Добро пожаловать!', duration: 8000, actions: [ { text: 'Показать справку', type: 'primary', handler: () => { this.showHelpModal(); } } ] }); }, 1000); } else { setTimeout(() => { this.components.notifications.info('ГеоДата Анализатор готов к работе'); }, 500); } }
    onThemeChanged(theme) { if (this.components.notifications) { const themeName = theme === 'dark' ? 'темная' : 'светлая'; this.components.notifications.info(`Включена ${themeName} тема`); } }
    handleGlobalError(error) { console.error('Глобальная ошибка:', error); if (this.components.notifications) { this.components.notifications.error(`Произошла неожиданная ошибка: ${error.message || error}`, { duration: 10000, actions: [ { text: 'Перезагрузить', type: 'primary', handler: () => { window.location.reload(); } } ] }); } }
    showCriticalError(error) { const errorDiv = document.createElement('div'); errorDiv.style.cssText = `position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: #dc2626; color: white; display: flex; align-items: center; justify-content: center; z-index: 9999; font-family: monospace; text-align: center; padding: 2rem;`; errorDiv.innerHTML = `<div><h1>Критическая ошибка</h1><p>Не удалось инициализировать приложение</p><pre style="margin: 1rem 0; padding: 1rem; background: rgba(0,0,0,0.3); border-radius: 4px;">${error.message || error}</pre><button onclick="window.location.reload()" style="background: white; color: #dc2626; border: none; padding: 0.75rem 1.5rem; border-radius: 4px; cursor: pointer; font-weight: bold;">Перезагрузить страницу</button></div>`; document.body.appendChild(errorDiv); }
    handleResize() { if (this.components.chat && this.components.chat.isOpen && this.components.chat.position) { const currentPos = this.components.chat.position; this.components.chat.setPosition(currentPos.x, currentPos.y); } }
    handleVisibilityChange() { if (document.hidden) this.saveAppState(); else if (this.components.history && this.components.history.isTableVisible) this.components.history.renderTable(); }
}

document.addEventListener('DOMContentLoaded', () => { window.GeoDataApp = new GeoDataApp(); });
window.App = window.GeoDataApp;


