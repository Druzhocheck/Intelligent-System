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
		const system = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
		const theme = saved || system;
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
