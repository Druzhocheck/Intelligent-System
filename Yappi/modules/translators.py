import json
from typing import List, Dict, Any, Callable, Optional


class BaseTranslator:
    """Базовый класс переводчика."""
    def __init__(self, commands: List[Dict[str, Any]], events: Optional[List[Dict[str, Any]]] = None, scopes: Optional[List[Dict[str, Any]]] = None):
        self.commands = commands
        self.events = events or []
        self.scopes = scopes or []
        self.mission_json = {"mission::Plan": {"name": "Mission", "note": "Описание миссии", "tasks": []}}

    def translate(self) -> None:
        raise NotImplementedError()
    
    def check_event_support(self) -> bool:
        return False

    def save_to_file(self, data) -> None:
        with open("mission.json", 'w', encoding='utf-8') as file:
            json.dump(data, file, ensure_ascii=False, indent=4)


class MMT3500Translator(BaseTranslator):

    
    def check_event_support(self) -> bool:

        return False
    
    def translate(self) -> None:
        # Проверка событий
        if self.events and not self.check_event_support():
            print("\033[93mПредупреждение: Обнаружены события, но платформа MMT-3500 может не поддерживать механизм событий.\033[0m")
            print("События будут проигнорированы при генерации mission.json.\n")
        
        tasks = []
        for command in self.commands:
            for key, value in command.items():
                if key == "миссия":
                    self.mission_json["mission::Plan"]["note"] = f"Глубина места: {value.get('глубина_места')}м"
                    if value.get("максимальное_время"):
                        self.mission_json["mission::Plan"]["max_time"] = value.get("максимальное_время")
                    continue

                elif key == "движение":
                    coords_str = value.get("координаты", "")
                    if isinstance(coords_str, str) and coords_str:
                        parts = coords_str.split(',')
                        if len(parts) == 2:
                            lat_str, lon_str = parts[0].strip(), parts[1].strip()
                            from Yappi.modules.trajectories import GeoCoordinateConverter
                            try:
                                lon, lat = GeoCoordinateConverter.convert_coordinates(lat_str, lon_str)
                                tasks.append(self.movement(value.get("высота"), value.get("скорость"), lon, lat))
                            except:
                                pass

                elif key == "зависание":
                    coords_str = value.get("координаты")
                    if coords_str and isinstance(coords_str, str):
                        parts = coords_str.split(',')
                        if len(parts) == 2:
                            lat_str, lon_str = parts[0].strip(), parts[1].strip()
                            from Yappi.modules.trajectories import GeoCoordinateConverter
                            try:
                                lon, lat = GeoCoordinateConverter.convert_coordinates(lat_str, lon_str)
                                tasks.append(self.hovering(value.get("высота"), value.get("время"), lon, lat))
                            except:
                                tasks.append(self.hovering(value.get("высота"), value.get("время")))
                    else:
                        tasks.append(self.hovering(value.get("высота"), value.get("время")))

                elif key == "устройство":
                    tasks.append(self.action(value.get("прибор"), value.get("статус")))

                elif key == "обследование_линии":
                    device = False
                    tasks.append(self.action(value.get("прибор"), "вкл"))
                    
                    coords_container = command[key].get("координаты") if isinstance(command[key], dict) else None
                    if coords_container:
                        for _, coordinate in coords_container.items():
                            for i in coordinate:
                                tasks.append(self.movement(value.get("высота"), value.get("скорость"), i[0], i[1]))
                                
                                if not device:
                                    tasks.append(self.action(value.get("прибор"), "пауза"))
                                    device = True
                                else:
                                    tasks.append(self.action(value.get("прибор"), "продолжить"))
                                    device = False
                    tasks.append(self.action(value.get("прибор"), "выкл"))

                elif (key == "обследование_фигуры") or ((key == "обследование_точки") and (value.get("траектория") == "меандр")):
                    device = False
                    tasks.append(self.action(value.get("прибор"), "вкл"))

                    coords_container = command[key].get("координаты") if isinstance(command[key], dict) else None
                    if not coords_container:
                        continue

                    for _, coordinate in coords_container.items():
                        for i in coordinate:
                            tasks.append(self.movement(value.get("высота"), value.get("скорость"), i[0], i[1]))

                            if not device:
                                tasks.append(self.action(value.get("прибор"), "пауза"))
                                device = True
                            else:
                                tasks.append(self.action(value.get("прибор"), "продолжить"))
                                device = False
                    tasks.append(self.action(value.get("прибор"), "выкл"))

                elif key == "обследование_точки":
                    tasks.append(self.action(value.get("прибор"), "вкл"))
                    coords_container = command[key].get("координаты") if isinstance(command[key], dict) else None
                    if coords_container:
                        for _, coordinate in coords_container.items():
                            for i in coordinate:
                                tasks.append(self.movement(value.get("высота"), value.get("скорость"), i[0], i[1]))

                    tasks.append(self.action(value.get("прибор"), "выкл"))

        self.mission_json["mission::Plan"]["tasks"] = tasks
        self.save_to_file(self.mission_json)

    def movement(self, depth, speed, lon, lat) -> dict:
        return {
            "id": "TackPoint",
            "TackPointUp": depth,
            "TackPointVelocity": speed,
            "TackPointLon": lon,
            "TackPointLat": lat,
        }

    def hovering(self, depth, time, lon=None, lat=None) -> dict:
        """Команда зависания на заданном горизонте."""
        hover = {
            "id": "Hover",
            "HoverUp": depth,
            "HoverTime": time
        }
        if lon is not None and lat is not None:
            hover["HoverLon"] = lon
            hover["HoverLat"] = lat
        return hover

    def action(self, device: str, status: str) -> Dict[str, Any]:
        device_lower = device.lower() if device else ""
        
        if device_lower in ["гбо", "гидролокатор"]:
            if status == "вкл":
                return {
                    "id": "SidesonarOn",
                    "SidesonarDist": 100,
                    "SidesonarPulse": 1500,
                    "SidesonarDecimation": 0,
                    "SidesonarRawData": False
                }
            if status == "пауза":
                return {"id": "SidesonarPause"}
            if status == "продолжить":
                return {"id": "SidesonarResume"}
            if status == "выкл":
                return {"id": "SidesonarOff"}

        if device_lower == "млэ":
            if status == "вкл":
                return {"id": "MBEOnHf"}
            if status == "пауза":
                return {"id": "MBEPause"}
            if status == "выкл":
                return {"id": "MBEOff"}

        if device_lower == "фотокамера":
            if status == "вкл":
                return {
                    "id": "PhotoOn",
                    "PhotoPeriod": 2,
                    "PhotoLight": 100,
                    "PhotoExposure": 7000,
                    "PhotoGain": 1,
                    "PhotoAuto": "true"
                }
            if status == "выкл":
                return {"id": "PhotoOff"}

        if device_lower == "эми":
            if status == "вкл":
                return {"id": "EMIOn"}
            if status == "выкл":
                return {"id": "EMIOff"}

        if device_lower == "профилограф":
            if status == "вкл":
                return {"id": "ProfilerOn"}
            if status == "выкл":
                return {"id": "ProfilerOff"}

        return {"id": "UnknownAction"}


TRANSLATOR_REGISTRY: Dict[str, type[BaseTranslator]] = {
    "mmt-3500": MMT3500Translator,
}


class Translator:
    """Фасад для выбора переводчика по модели машины."""
    def __init__(self, commands: List[Dict[str, Any]], machine: str = "mmt-3500", events: Optional[List[Dict[str, Any]]] = None, scopes: Optional[List[Dict[str, Any]]] = None) -> None:
        self.output: Any = None
        self.output_text: str = ""
        translator_cls = TRANSLATOR_REGISTRY.get(machine.lower(), MMT3500Translator)
        translator = translator_cls(commands, events, scopes)
        translator.translate()

        if hasattr(translator, "mission_json"):
            self.output = translator.mission_json
        elif hasattr(translator, "output"):
            self.output = translator.output

        if isinstance(self.output, str):
            self.output_text = self.output
        elif self.output is not None:
            self.output_text = json.dumps(self.output, ensure_ascii=False, indent=4)

    def get_result(self) -> str:
        return self.output_text
