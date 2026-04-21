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
            this.updateStatus('❌ Браузер не поддерживает запись аудио');
            console.warn('[AUDIO] Браузер не поддерживает Web Audio API');
            return false;
        }

        try {
            // Запрашиваем доступ к микрофону
            this.updateStatus('🎤 Запрос доступа к микрофону...');
            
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
            this.updateStatus('🔴 Запись... нажмите стоп для завершения');
            
            console.log('[AUDIO] Запись началась');
            return true;
            
        } catch (error) {
            let errorMsg = '❌ Ошибка доступа к микрофону: ';
            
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
        this.updateStatus('⏳ Отправка на сервер...');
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
                    `⏳ Загрузка модели... ${statusData.details}` :
                    `⏳ ${statusData.message}`;
                this.updateStatus(msg);
                console.log('[AUDIO] Модель загружается');
                return;
            }
            
            if (statusData.status === 'error' || statusData.status === 'not_initialized') {
                let errorMsg = statusData.message || 'Обработчик не готов';
                if (statusData.details) {
                    errorMsg += ` - ${statusData.details}`;
                }
                this.updateStatus(`❌ ${errorMsg}`);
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
            
            const result = await response.json();
            
            console.log('[AUDIO] Ответ сервера:', result);
            
            if (!response.ok) {
                if (result.status === 'initializing') {
                    this.updateStatus(`⏳ Модель загружается. ${result.message}`);
                } else {
                    throw new Error(result.message || `HTTP ${response.status}`);
                }
                return;
            }
            
            if (result.status === 'ok') {
                console.log('[AUDIO] Текст распознан:', result.text);
                this.updateStatus(`✅ Распознано! (${result.duration}сек, точность ${Math.round(result.confidence*100)}%)`);
                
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
            this.updateStatus(`❌ Ошибка: ${error.message}`);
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
            if (icon) icon.textContent = '⏹️';
            if (text) text.textContent = 'Стоп';
            this.button.style.backgroundColor = '#dc2626';
        } else {
            this.button.classList.remove('recording');
            const icon = this.button.querySelector('.voice-icon');
            const text = this.button.querySelector('span:not(.voice-icon)');
            if (icon) icon.textContent = '🎙️';
            if (text) text.textContent = 'Записать';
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
