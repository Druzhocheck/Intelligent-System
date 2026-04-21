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