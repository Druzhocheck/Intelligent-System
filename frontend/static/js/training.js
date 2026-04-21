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
