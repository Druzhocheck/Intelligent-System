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
            this.updateStatus('🎤 Слушаю... (нажмите снова для остановки)');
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
                this.updateStatus('📝 ' + interimTranscript);
            } else if (this.transcript) {
                this.updateStatus('✓ ' + this.transcript.trim());
            }
        };

        this.recognition.onerror = (event) => {
            console.error('[SPEECH] Ошибка распознавания:', event.error);
            let errorMessage = '❌ Ошибка: ';
            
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
                this.updateStatus('🎤 Готов слушать');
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
            if (icon) icon.textContent = '⏹️';
            if (text) text.textContent = 'Стоп';
            this.button.style.backgroundColor = '#dc2626';
        } else {
            this.button.classList.remove('recording');
            const icon = this.button.querySelector('.voice-icon');
            const text = this.button.querySelector('span:not(.voice-icon)');
            if (icon) icon.textContent = '🎤';
            if (text) text.textContent = 'Говорить';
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
