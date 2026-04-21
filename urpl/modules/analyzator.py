import re
from typing import Any, Dict, List, Optional


class Lexical:
    """Класс для определения типа конструкции языка - переменная, функция, условие, события."""

    def __init__(self, token :str):
        self.token = token

    def isvariable(self) -> bool:
        return "=" in self.token
        
    def isfunction(self) -> bool:
        token_stripped = self.token.strip()
        if "(" not in token_stripped or ")" not in token_stripped:
            return False
        event_keywords = ['событие', 'конец_события', 'триггер', 'область_события', 'конец_области']
        if any(token_stripped.startswith(kw) for kw in event_keywords):
            return False
        return True
        
    def iscondition(self) -> str:
        """Deprecated: use isevent() instead"""
        return self.token.strip().startswith('событие')
    
    def isevent(self) -> str:
        """Проверяет, является ли токен ключевым словом события"""
        token_stripped = self.token.strip()
        event_keywords = ['событие', 'конец_события', 'триггер', 'область_события', 'конец_области']
        return any(token_stripped.startswith(kw) for kw in event_keywords)
    
    def get_event_keyword(self) -> Optional[str]:
        """Возвращает ключевое слово события, если токен является событием"""
        token_stripped = self.token.strip()
        event_keywords = ['событие', 'конец_события', 'триггер', 'область_события', 'конец_области']
        for kw in event_keywords:
            if token_stripped.startswith(kw):
                return kw
        return None
    
    def check_type(self) -> str:
        if self.isvariable():
            return "variable"
        elif self.isfunction():
            return "function"
        elif self.isevent():
            return "event"
        else:
            return "addition"
    
    def get_type(self) -> str:
        return self.check_type()

class Variables:

    __slots__ = ('_variables',)
    
    def __init__(self) -> None:
        self._variables: Dict[str, Any] = {}
    
    @property
    def variables(self) -> Dict[str, Any]:
        """Возвращает словарь всех переменных"""
        return self._variables.copy()
    
    def set_raw_variable(self, raw_variable: str) -> None:

        name, value = map(str.strip, raw_variable.split('=', 1))
        self._variables[name] = value
    
    def set_variable(self, name: str, value: str) -> None:

        try:
            self._variables[name] = eval(value)
        except (NameError, SyntaxError):
            self._variables[name] = value
    
    def get_variable_names(self) -> List[str]:
        """Возвращает список имен всех переменных."""
        return list(self._variables.keys())
    
    def get_variable(self, name: str, default: Optional[Any] = None) -> Any:

        if name not in self._variables:
            return default
            
        value = self._variables[name]
        try:
            return eval(value) if isinstance(value, str) else value
        except (NameError, SyntaxError):
            return value
    
    def __contains__(self, name: str) -> bool:
        """Проверяет, существует ли переменная с указанным именем."""
        return name in self._variables
    
    def __getitem__(self, name: str) -> Any:
        """Возвращает значение переменной через синтаксис квадратных скобок."""
        return self.get_variable(name)
    
    def __setitem__(self, name: str, value: Any) -> None:
        """Устанавливает значение переменной через синтаксис квадратных скобок."""
        self._variables[name] = value

class Commands:

    def __init__(self) -> None:
        pass

    def set_raw_command(self, raw_command :str) -> list:
        pattern = re.compile(r'(\w+)\(([^)]+)\)')
        result = {key: (float(value) if value.replace('.', '', 1).isdigit() else value) for key, value in pattern.findall(raw_command.strip(raw_command.split('(')[0].strip()))}
        self.command = {self.set_title_command(raw_command) : result}
        return self.command
    
    def set_title_command(self, raw_command :str) -> None:
        return raw_command.split('(')[0].strip()

    def get_command(self) -> dict:
        return self.command
    
class Events:
    
    __slots__ = ('_events', '_scopes', '_current_event', '_current_scope', '_in_event_block', '_in_scope_block')
    
    def __init__(self) -> None:
        self._events: List[Dict[str, Any]] = []
        self._scopes: List[Dict[str, Any]] = []
        self._current_event: Optional[Dict[str, Any]] = None
        self._current_scope: Optional[Dict[str, Any]] = None
        self._in_event_block: bool = False
        self._in_scope_block: bool = False
    
    def start_event(self, line_number: int) -> None:
        """Начать блок события"""
        if self._in_event_block:
            raise ValueError(f"Вложенные события не поддерживаются (строка {line_number})")
        
        self._current_event = {
            'trigger': None,
            'actions': [],
            'scope': 'global',
            'start_line': line_number,
            'end_line': None
        }
        self._in_event_block = True
    
    def set_trigger(self, trigger_type: str, line_number: int) -> None:
        """Установить триггер для текущего события"""
        if not self._in_event_block:
            raise ValueError(f"Триггер должен быть внутри блока события (строка {line_number})")
        
        if self._current_event['trigger'] is not None:
            raise ValueError(f"Событие уже имеет триггер (строка {line_number})")
        
        self._current_event['trigger'] = trigger_type
    
    def add_event_action(self, command: Dict[str, Any]) -> None:
        """Добавить команду-действие к текущему событию"""
        if not self._in_event_block:
            raise ValueError("Команда должна быть внутри блока события")
        
        self._current_event['actions'].append(command)
    
    def end_event(self, line_number: int) -> None:
        """Завершить блок события"""
        if not self._in_event_block:
            raise ValueError(f"'конец_события' без соответствующего 'событие' (строка {line_number})")
        
        if self._current_event['trigger'] is None:
            raise ValueError(f"Событие должно содержать 'триггер(<type>)' (строка {self._current_event['start_line']})")
        
        self._current_event['end_line'] = line_number
        self._events.append(self._current_event)
        self._current_event = None
        self._in_event_block = False
    
    def start_scope(self, line_number: int) -> None:
        """Начать блок области события"""
        if self._in_scope_block:
            raise ValueError(f"Вложенные области событий не поддерживаются (строка {line_number})")
        
        self._current_scope = {
            'commands': [],
            'start_line': line_number,
            'end_line': None
        }
        self._in_scope_block = True
    
    def add_scope_command(self, command: Dict[str, Any]) -> None:
        """Добавить команду к текущей области события"""
        if not self._in_scope_block:
            raise ValueError("Команда должна быть внутри блока области события")
        
        self._current_scope['commands'].append(command)
    
    def end_scope(self, line_number: int) -> None:
        """Завершить блок области события"""
        if not self._in_scope_block:
            raise ValueError(f"'конец_области' без соответствующего 'область_события' (строка {line_number})")
        
        self._current_scope['end_line'] = line_number
        self._scopes.append(self._current_scope)
        self._current_scope = None
        self._in_scope_block = False
    
    def is_in_event_block(self) -> bool:
        """Проверить, находимся ли в блоке события"""
        return self._in_event_block
    
    def is_in_scope_block(self) -> bool:
        """Проверить, находимся ли в блоке области события"""
        return self._in_scope_block
    
    def get_events(self) -> List[Dict[str, Any]]:
        """Получить все события"""
        return self._events.copy()
    
    def get_scopes(self) -> List[Dict[str, Any]]:
        """Получить все области событий"""
        return self._scopes.copy()
    
    def validate(self) -> None:
        """Валидация всех событий и областей"""
        if self._in_event_block:
            raise ValueError(f"Событие на строке {self._current_event['start_line']} не завершено ключевым словом 'конец_события'")
        
        if self._in_scope_block:
            raise ValueError(f"'область_события' на строке {self._current_scope['start_line']} не имеет соответствующего 'конец_области'")
    
    def __len__(self) -> int:
        """Возвращает количество событий"""
        return len(self._events)
    
    def __bool__(self) -> bool:
        """Проверяет, есть ли события"""
        return len(self._events) > 0

class Analyzator:
    """Класс для выполнения лексического, синтаксического и семантического анализа."""

    def __init__(self, data: list):

        self.data = data
        self.variables = Variables()  # Хранение переменных
        self.commands = Commands()  # Хранение команд
        self.events = Events()  # Хранение событий

    def lexical_analysis(self) -> tuple[list[str], list[str]]:
 
        tokens = []
        token_types = []

        for line in self.data:
            lex = Lexical(line)
            token_type = lex.get_type()

            if token_type == "addition" and tokens:
                tokens[-1] += f" {line}"  # Объединяем добавления с предыдущей строкой
            else:
                tokens.append(line)
                token_types.append(token_type)

        return token_types, tokens

    def syntactic_analysis(self, token_type: str, token: str, line_number: int) -> Optional[dict]:

        if token_type == "function":
            raw_command = self.commands.set_raw_command(token)
            
            # Если внутри блока события, команду как действие
            if self.events.is_in_event_block():
                self.events.add_event_action(raw_command)
                return None
            
            # Если внутри блока области события, команду в область
            if self.events.is_in_scope_block():
                self.events.add_scope_command(raw_command)
            
            return self.semantic_analysis(raw_command)
        
        elif token_type == "event":
            # Обработка ключевых слов событий
            lex = Lexical(token)
            keyword = lex.get_event_keyword()
            
            if keyword == 'событие':
                self.events.start_event(line_number)
            
            elif keyword == 'триггер':
                # Извлечь тип триггера
                match = re.match(r'триггер\(([^)]+)\)', token.strip())
                if match:
                    trigger_type = match.group(1).strip()
                    self.events.set_trigger(trigger_type, line_number)
                else:
                    raise ValueError(f"Неверный синтаксис триггера на строке {line_number}: {token}")
            
            elif keyword == 'конец_события':
                self.events.end_event(line_number)
            
            elif keyword == 'область_события':
                self.events.start_scope(line_number)
            
            elif keyword == 'конец_области':
                self.events.end_scope(line_number)
            
            return None
        
        return None

    def semantic_analysis(self, command: dict) -> dict:

        for key, value in command.items():
            for param, param_value in value.items():
                if param_value in self.variables.get_variable_names():
                    command[key][param] = self.variables.get_variable(param_value)
        return command

    def analyze(self) -> dict:

        token_types, tokens = self.lexical_analysis()
        commands = []

        for line_number, (token_type, token) in enumerate(zip(token_types, tokens), start=1):
            if token_type == "variable":
                self.variables.set_raw_variable(token)
            else:
                analyzed = self.syntactic_analysis(token_type, token, line_number)
                if analyzed:
                    commands.append(analyzed)
        
        # Валидация событий (проверка закрытых блоков)
        self.events.validate()
        
        result = {
            'commands': commands,
            'events': self.events.get_events(),
            'scopes': self.events.get_scopes()
        }

        return result