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
            this.showWelcomeMessage();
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
    showWelcomeMessage() { if (!this.components.notifications) return; const isFirstRun = !this.components.storage?.has('appState'); if (isFirstRun) { setTimeout(() => { this.components.notifications.show('Добро пожаловать в ГеоДата Анализатор! Загрузите файл с географическими данными для начала работы.', 'info', { title: 'Добро пожаловать!', duration: 8000, actions: [ { text: 'Показать справку', type: 'primary', handler: () => { this.showHelpModal(); } } ] }); }, 1000); } else { setTimeout(() => { this.components.notifications.info('ГеоДата Анализатор готов к работе'); }, 500); } }
    onThemeChanged(theme) { if (this.components.notifications) { const themeName = theme === 'dark' ? 'темная' : 'светлая'; this.components.notifications.info(`Включена ${themeName} тема`); } }
    handleGlobalError(error) { console.error('Глобальная ошибка:', error); if (this.components.notifications) { this.components.notifications.error(`Произошла неожиданная ошибка: ${error.message || error}`, { duration: 10000, actions: [ { text: 'Перезагрузить', type: 'primary', handler: () => { window.location.reload(); } } ] }); } }
    showCriticalError(error) { const errorDiv = document.createElement('div'); errorDiv.style.cssText = `position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: #dc2626; color: white; display: flex; align-items: center; justify-content: center; z-index: 9999; font-family: monospace; text-align: center; padding: 2rem;`; errorDiv.innerHTML = `<div><h1>Критическая ошибка</h1><p>Не удалось инициализировать приложение</p><pre style="margin: 1rem 0; padding: 1rem; background: rgba(0,0,0,0.3); border-radius: 4px;">${error.message || error}</pre><button onclick="window.location.reload()" style="background: white; color: #dc2626; border: none; padding: 0.75rem 1.5rem; border-radius: 4px; cursor: pointer; font-weight: bold;">Перезагрузить страницу</button></div>`; document.body.appendChild(errorDiv); }
    handleResize() { if (this.components.chat && this.components.chat.isOpen) { const currentPos = this.components.chat.position; this.components.chat.setPosition(currentPos.x, currentPos.y); } }
    handleVisibilityChange() { if (document.hidden) this.saveAppState(); else if (this.components.history && this.components.history.isTableVisible) this.components.history.renderTable(); }
}

document.addEventListener('DOMContentLoaded', () => { window.GeoDataApp = new GeoDataApp(); });
window.App = window.GeoDataApp;
