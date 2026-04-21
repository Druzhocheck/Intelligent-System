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