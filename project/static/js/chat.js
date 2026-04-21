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
        this.init();
    }

    init() {
        this.bindElements();
        this.bindEvents();
        this.initDrag();
        this.loadPosition();
        this.loadMessages();
        this.setupResponses();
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
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.isOpen) this.close(); });
    }

    initDrag() {
        /**
         * Инициализирует функцию перемещения окна чата
         */
        if (!this.elements.header || !this.elements.window) return;

        let isDragging = false;
        let currentX = 0;
        let currentY = 0;
        let initialX = 0;
        let initialY = 0;

        this.elements.header.addEventListener('mousedown', (e) => {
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
            if (!isDragging || !this.isOpen) return;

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
        if (!this.elements.window) return;
        this.elements.window.style.left = '50%';
        this.elements.window.style.top = '50%';
        this.elements.window.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
    }

    open() {
        if (this.isOpen) return;
        this.isOpen = true;
        this.elements.overlay?.classList.add('show');
        this.setPositionFromStorage();
        setTimeout(() => this.elements.input?.focus(), 200);
        this.scrollToBottom();
        // Trigger model initialization on server (non-blocking)
        this.initModel();
        // Инициализируем оба режима распознавания речи
        this.setupSpeechRecognition();
        this.setupOfflineAudioRecorder();
        // Если офлайн режим активен, проверяем статус
        if (this.audioMode === 'offline') {
            this.checkAudioProcessorStatus();
        }
    }

    close() {
        if (!this.isOpen) return;
        this.isOpen = false;
        this.elements.overlay?.classList.remove('show');
        this.savePosition();
    }

    setPositionFromStorage() {
        if (window.AppStorage && this.elements.window) {
            const pos = window.AppStorage.getChatPosition?.() || { x: 0, y: 0 };
            this.setPosition(pos.x, pos.y);
        }
    }

    setPosition(x = 0, y = 0) {
        if (!this.elements.window) return;
        this.elements.window.style.left = '50%';
        this.elements.window.style.top = '50%';
        this.elements.window.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
        this.position = { x, y };
    }

    savePosition(x = 0, y = 0) {
        const pos = x !== undefined && y !== undefined ? { x, y } : (this.position || { x: 0, y: 0 });
        if (window.AppStorage) window.AppStorage.setChatPosition?.(pos);
    }

    loadPosition() {
        // noop: position handled when opening
    }

    sendMessage() {
        const text = this.elements.input?.value?.trim();
        if (!text) return;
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
        .then(r => {
            clearTimeout(timeoutId);
            if (!r.ok) {
                throw new Error(`HTTP ${r.status}: ${r.statusText}`);
            }
            return r.json();
        })
        .then(res => {
            this.hideTyping();  // ✅ ВСЕГДА убирается
            if (res.status === 'ok') {
                const generatedCode = res.response || 'Пустой ответ от модели';
                this.addMessage(generatedCode, 'system');
                // Отображаем сгенерированный код в textarea
                this.displayCodeInTextarea(generatedCode);
            } else if (res.status === 'initializing') {
                this.addMessage('⏳ ' + (res.message || 'Модель инициализируется. Подождите несколько минут и попробуйте снова.'), 'system');
            } else if (res.status === 'not_ready') {
                this.addMessage('⚠️ ' + (res.message || 'Модель не готова. Попробуйте повторить инициализацию.'), 'system');
            } else if (res.status === 'error') {
                this.addMessage('❌ ' + (res.message || res.error || 'Произошла ошибка на сервере'), 'system');
            } else {
                this.addMessage('⚠️ Неожиданный ответ сервера: ' + JSON.stringify(res), 'system');
            }
        })
        .catch(err => {
            clearTimeout(timeoutId);
            this.hideTyping();  // ✅ ВСЕГДА убирается при ошибке
            console.error('Chat error', err);
            
            if (err.name === 'AbortError') {
                this.addMessage('⏱️ Превышено время ожидания (60 сек). Модель может быть перегружена или не инициализирована. Попробуйте еще раз через минуту.', 'system');
            } else if (err.message.includes('HTTP')) {
                this.addMessage('❌ Ошибка сервера: ' + err.message, 'system');
            } else {
                this.addMessage('❌ Ошибка при обращении к серверу: ' + (err.message || err), 'system');
            }
        });
    }

    initModel() {
        fetch('/api/init', { method: 'POST' })
            .then(r => r.json())
            .then(data => {
                if (data.status === 'initializing') {
                    this.addMessage(data.message || 'Модель инициализируется на сервере. Подождите несколько минут.', 'system');
                } else if (data.status === 'ready') {
                    this.addMessage(data.message || 'Модель готова к общению.', 'system');
                } else if (data.status === 'error') {
                    this.addMessage(data.message || 'Ошибка инициализации модели', 'system');
                }
            }).catch(err => {
                console.warn('init error', err);
                this.addMessage('Ошибка при запуске инициализации: ' + (err.message || err), 'system');
            });
    }

    showTyping() {
        if (!this.elements.messages) return;
        const el = document.createElement('div');
        el.className = 'message system-message typing-indicator';
        el.innerHTML = `<div class="message-avatar">🤖</div><div class="message-content"><p>Печатает...</p></div>`;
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
        wrapper.innerHTML = `<div class="message-avatar">${msg.role === 'user' ? '🙂' : '🤖'}</div><div class="message-content"><p>${this.formatMessage(msg.text)}</p></div>`;
        this.elements.messages.appendChild(wrapper);
        this.scrollToBottom();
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
                    this.addMessage('История диалога очищена ✓', 'system');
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
                const errorMsg = 'Ошибка при обращении к серверу: ' + (err.message || err);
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
                if (icon) icon.textContent = '💾';
                this.elements.audioModeToggle.title = 'Переключиться на онлайн (Web Speech API)';
            }
        } else {
            this.audioMode = 'online';
            this.addMessage('🌐 Режим: Онлайн (Google Web Speech API)', 'system');
            if (this.elements.audioModeToggle) {
                const icon = this.elements.audioModeToggle.querySelector('.mode-icon');
                if (icon) icon.textContent = '🌐';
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
                        `⏳ ${data.message}\n📦 ${data.details}` : 
                        `⏳ ${data.message}`;
                    this.addMessage(msg, 'system');
                    console.log('[CHAT] Модель загружается:', data.message);
                } else if (data.status === 'ready') {
                    this.addMessage('✅ Модель Whisper готова к распознаванию речи!', 'system');
                    console.log('[CHAT] Модель готова');
                } else if (data.status === 'error') {
                    let errorMsg = `❌ Ошибка: ${data.message}`;
                    if (data.details) {
                        errorMsg += `\n💡 ${data.details}`;
                    }
                    this.addMessage(errorMsg, 'system');
                    console.error('[CHAT] Ошибка модели:', data);
                } else if (data.status === 'not_initialized') {
                    this.addMessage('⚠️ Обработчик не инициализирован. Пожалуйста, перезагрузите страницу.', 'system');
                    console.warn('[CHAT] Обработчик не инициализирован');
                }
            })
            .catch(err => {
                console.warn('[CHAT] Ошибка при проверке статуса:', err);
                this.addMessage('⚠️ Ошибка при проверке статуса аудио. Проверьте консоль браузера.', 'system');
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