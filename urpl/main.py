from modules.parser import Parser
from modules.analyzator import Analyzator
from modules.processing import ParametersValidator
from modules.trajectories import Figure, LineObservation
from modules.extended_commands import ExtendedCommandsExpander
import json
from modules.translators import Translator
import sys

GREEN = '\033[93m'
RED = '\033[91m'
RESET = '\033[0m'

if __name__ == "__main__":
    # Выбор файла миссии - по умолчанию test_events.yappi для тестирования
    mission_file = sys.argv[1] if len(sys.argv) > 1 else "test_events.yappi"
    
    app = Parser(mission_file, "mmt-3500") 
    tokens = app.get_tokens()

    analysis_result = Analyzator(tokens).analyze()
    commands = analysis_result['commands']
    events = analysis_result['events']
    scopes = analysis_result['scopes']
    
    # Вывести информацию о событиях
    if events:
        print(f"\n{GREEN}Обнаружено событий: {len(events)}{RESET}")
        for i, event in enumerate(events, 1):
            print(f"  Событие {i}: триггер='{event['trigger']}', действий={len(event['actions'])}")
    
    if scopes:
        print(f"{GREEN}Обнаружено областей событий: {len(scopes)}{RESET}\n")

    result = None
    try:
        validator = ParametersValidator("metadata/parameters.json")
        result = validator.validate(commands)
        print(f"\n{GREEN}Валидация успешна завершилась.{RESET}\n")
        
        # Расширение команд (Extended Commands Module)
        expander = ExtendedCommandsExpander("library")
        if expander.library.commands:
            print(f"{GREEN}Модуль расширенных команд загружен ({len(expander.library.commands)} команд).{RESET}\n")
            result = expander.expand_commands(result)
            print(f"{GREEN}Расширенные команды обработаны.{RESET}\n")
        
        validator.save_to_txt(result, "verification.yappi")
        print(f"{GREEN}Верифицированный код на ЯППИ записан в файл verification.yappi.{RESET}\n")
    except FileNotFoundError as e:
        print(f"{RED}Ошибка: {e}. Проверьте путь к файлу параметров.{RESET}\n")
    except json.JSONDecodeError:
        print(f"{RED}Ошибка: Некорректный формат JSON в файле параметров.{RESET}\n")
    except Exception as e:
        print(f"{RED}Неизвестная ошибка: {e}{RESET}\n")

    if result is None:
        print(f"{RED}Выполнение остановлено из-за ошибок валидации.{RESET}")
        sys.exit(1)

    for command in result:
        for key, value in command.items():
            if key in ["обследование_фигуры", "обследование_точки"]:
                def prompt_for_coordinates(cmd_key: str):
                    while True:
                        user_input = input(f"Введите координаты для команды {cmd_key} в формате 'широта, долгота' (например: 43.114550, 131.923523): ").strip()
                        if not user_input:
                            print("Координаты не введены. Попробуйте ещё раз.")
                            continue
                        parts = [p.strip() for p in user_input.split(',')]
                        if len(parts) != 2:
                            print("Неверный формат. Ожидается 'широта, долгота'.")
                            continue
                        lat_raw, lon_raw = parts[0], parts[1]
                        if any(c in lat_raw for c in ['*', '°']) or any(c.isalpha() for c in lat_raw):
                            lat_str = lat_raw
                        else:
                            try:
                                lat_val = float(lat_raw)
                            except ValueError:
                                print("Широта должна быть числом или содержать символ направления. Попробуйте ещё раз.")
                                continue
                            lat_dir = 'СШ' if lat_val >= 0 else 'ЮШ'
                            lat_str = f"{abs(lat_val)}*{lat_dir}"

                        if any(c in lon_raw for c in ['*', '°']) or any(c.isalpha() for c in lon_raw):
                            lon_str = lon_raw
                        else:
                            try:
                                lon_val = float(lon_raw)
                            except ValueError:
                                print("Долгота должна быть числом или содержать символ направления. Попробуйте ещё раз.")
                                continue
                            lon_dir = 'ВД' if lon_val >= 0 else 'ЗД'
                            lon_str = f"{abs(lon_val)}*{lon_dir}"

                        return lat_str, lon_str

                coord_raw = value.get('координаты')
                if isinstance(coord_raw, dict):
                    continue
                if isinstance(coord_raw, str):
                    # Удаляем квадратные скобки если есть
                    coord_str = coord_raw.strip()
                    if coord_str.startswith('[') and coord_str.endswith(']'):
                        coord_str = coord_str[1:-1]
                    
                    parts = [p.strip() for p in coord_str.split(',')]
                    if len(parts) == 2 and parts[0] and parts[1]:
                        latitude, longitude = parts[0], parts[1]
                    else:
                        print(f"Неверный формат координат в команде {key}.")
                        latitude, longitude = prompt_for_coordinates(key)
                else:
                    latitude, longitude = prompt_for_coordinates(key)

                value['координаты'] = {
                    "координаты": Figure(key, command, latitude, longitude).coordinates()
                }
            
            elif key == "обследование_линии":
                coord_raw = value.get('координаты')
                if isinstance(coord_raw, dict):
                    continue
                if isinstance(coord_raw, str):
                    value['координаты'] = {
                        "координаты": LineObservation(key, command, coord_raw).coordinates()
                    }
                else:
                    coords_input = input(f"Введите массив координат для линии (формат: '43.11*СШ, 131.92*ВД; 43.12*СШ, 131.93*ВД'): ").strip()
                    if coords_input:
                        value['координаты'] = {
                            "координаты": LineObservation(key, command, coords_input).coordinates()
                        }
    
    # Передаём события в транслятор
    Translator(result, app.machine, events=events, scopes=scopes)