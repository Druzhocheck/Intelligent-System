
import re
from typing import List, Tuple


class YappiValidator:
    """Валидирует и исправляет код на языке ЯППИ"""
    
    VALID_COMMANDS = {
        'миссия', 'обследование_фигуры', 'обследование_линии',
        'обследование_точки', 'движение', 'зависание'
    }
    
    MISSION_PARAMS = {'глубина_места', 'максимальное_время'}
    
    POINT_PARAMS = {'координаты', 'прибор', 'высота', 'скорость'}
    
    FIGURE_PARAMS = {
        'фигура', 'координаты', 'длина', 'ширина', 'радиус',
        'прибор', 'траектория', 'межгалс', 'высота', 'скорость'
    }
    
    LINE_PARAMS = {'координаты_начала', 'координаты_конца', 'прибор', 'высота', 'скорость'}
    
    MOVEMENT_PARAMS = {'координаты', 'глубина', 'высота', 'скорость'}
    
    HOVER_PARAMS = {'время', 'координаты', 'высота'}
    
    def validate(self, code: str) -> Tuple[bool, List[str]]:
        """Валидирует код и возвращает (is_valid, errors)"""
        errors = []
        lines = code.strip().split('\n')
        
        if not lines:
            return False, ["Пустой код"]
        
        # Проверка первой команды
        if not lines[0].strip().startswith('миссия('):
            errors.append("Код должен начинаться с команды 'миссия'")
        
        for i, line in enumerate(lines, 1):
            line = line.strip()
            if not line:
                continue
            
            # Проверка валидной команды
            cmd = self._extract_command(line)
            if cmd not in self.VALID_COMMANDS:
                errors.append(f"Строка {i}: Неизвестная команда '{cmd}'")
            
            # Проверка дублирования координат
            if 'координаты(координаты(' in line:
                errors.append(f"Строка {i}: Дублирование 'координаты'")
            
            # Проверка лишних параметров
            if cmd == 'обследование_точки' and 'точка()' in line:
                errors.append(f"Строка {i}: Лишний параметр 'точка()'")
        
        return len(errors) == 0, errors
    
    def fix(self, code: str) -> str:
        """Автоматически исправляет типичные ошибки в коде"""
        lines = code.strip().split('\n')
        fixed_lines = []
        
        for line in lines:
            line = line.strip()
            if not line:
                continue
            
            # Исправление дублирования координат
            line = re.sub(r'координаты\(координаты\(([^)]+)\)\)', r'координаты(\1)', line)
            
            # Удаление точка()
            line = re.sub(r',?\s*точка\(\)\s*,?', '', line)
            
            # Исправление неправильных параметров
            line = line.replace('высота_исследования', 'высота')
            line = line.replace('высота_места', 'высота')
            
            # Очистка лишних запятых
            line = re.sub(r',\s*,', ',', line)
            line = re.sub(r',\s*\)', ')', line)
            line = re.sub(r'\(\s*,', '(', line)
            
            fixed_lines.append(line)
        
        return '\n'.join(fixed_lines)
    
    def validate_and_fix(self, code: str) -> Tuple[str, List[str]]:
        """Валидирует и исправляет код, возвращает (fixed_code, warnings)"""
        warnings = []
        
        # Проверка перед исправлением
        is_valid, errors = self.validate(code)
        if errors:
            warnings.extend([f"Обнаружена ошибка: {e}" for e in errors])
        
        # Исправление
        fixed_code = self.fix(code)
        
        # Проверка после исправления
        is_valid_after, errors_after = self.validate(fixed_code)
        if not is_valid_after:
            warnings.extend([f"Не удалось исправить: {e}" for e in errors_after])
        
        return fixed_code, warnings
    
    @staticmethod
    def _extract_command(line: str) -> str:
        """Извлекает название команды из строки"""
        match = re.match(r'([а-яё_]+)\(', line)
        return match.group(1) if match else ""
