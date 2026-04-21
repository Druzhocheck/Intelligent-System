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
                    window.Notifications.success('Трансляция успешно завершена ✓');
                }

                // Показываем результат в диалоговом окне
                if (window.ChatSystem) {
                    window.ChatSystem.addMessage(`✅ Трансляция завершена:\n\n${res.result.substring(0, 200)}${res.result.length > 200 ? '...' : ''}`, 'system');
                }

            } else if (res.status === 'missing_parameters') {
                // Требуются параметры
                console.log('[DataProcessor] Требуются параметры:', res.parameters);
                
                if (window.ChatSystem) {
                    window.ChatSystem.addMessage('⚠️ Для трансляции требуются дополнительные параметры:', 'system');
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
                    window.ChatSystem.addMessage(`❌ Ошибка трансляции: ${errorMsg}`, 'system');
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
                window.ChatSystem.addMessage(`❌ ${errorMsg}`, 'system');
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