"""
Extended Commands Module for ЯППИ

This module expands extended commands (расширенные команды) into sequences
of low-level and basic commands during the translation process.

Works similar to preprocessor macros - extended commands are replaced with
their implementations before the low-level commands module processes them.
"""

import json
import os
import re
from pathlib import Path
from typing import Dict, List, Any, Optional


class ExtendedCommandDefinition:
    """Represents an extended command definition loaded from library."""
    
    def __init__(self, definition: Dict[str, Any]):
        self.name = definition['name']
        self.description = definition.get('description', '')
        self.parameters = definition['parameters']
        self.expansion = definition['expansion']
        self.metadata = definition.get('metadata', {})
        
    def validate_parameters(self, provided_params: Dict[str, Any]) -> bool:
        """Validate that all required parameters are provided."""
        for param_name, param_def in self.parameters.items():
            if param_def['required'] and param_name not in provided_params:
                raise ValueError(f"Required parameter '{param_name}' missing for command '{self.name}'")
        return True
    
    def expand(self, provided_params: Dict[str, Any]) -> List[Dict[str, Any]]:
        """
        Expand the extended command with provided parameters.
        
        Returns a list of expanded command dictionaries.
        """
        self.validate_parameters(provided_params)
        
        expanded_commands = []
        
        for step in self.expansion:
            expanded_cmd = self._expand_step(step, provided_params)
            expanded_commands.append(expanded_cmd)
            
        return expanded_commands
    
    def _substitute_params(self, value: Any, params: Dict[str, Any]) -> Any:
        """Substitute {param_name} placeholders with actual values."""
        if isinstance(value, str):
            # Handle string placeholders like {координаты}
            if value.startswith('{') and value.endswith('}'):
                param_name = value[1:-1]  # Remove { }
                if param_name in params:
                    return params[param_name]
                else:
                    # Special placeholder like {found_object_coordinates}
                    return value
            else:
                # Regular string, may contain inline placeholders
                result = value
                for param_name, param_value in params.items():
                    placeholder = f"{{{param_name}}}"
                    if placeholder in result:
                        result = result.replace(placeholder, str(param_value))
                return result
        elif isinstance(value, (int, float, bool)):
            # Hard-coded numeric/boolean value
            return value
        elif isinstance(value, list):
            # List value (e.g., coordinates)
            return [self._substitute_params(item, params) for item in value]
        elif isinstance(value, dict):
            # Dict value
            return {k: self._substitute_params(v, params) for k, v in value.items()}
        else:
            return value
    
    def _expand_step(self, step: Dict[str, Any], params: Dict[str, Any]) -> Dict[str, Any]:
        """Expand a single step in the command expansion."""
        expanded = {
            'command': step['command'],
            'parameters': {}
        }
        
        # Copy event-related fields if present
        if step.get('event_based'):
            expanded['event_based'] = True
            expanded['event_trigger'] = self._substitute_params(step.get('event_trigger', ''), params)
        
        # Expand parameters - substitute {param_name} with actual values
        for param_name, param_value in step['parameters'].items():
            expanded['parameters'][param_name] = self._substitute_params(param_value, params)
                
        return expanded


class ExtendedCommandsLibrary:
    """Manages the library of extended command definitions."""
    
    def __init__(self, library_path: str):
        self.library_path = Path(library_path)
        self.commands: Dict[str, ExtendedCommandDefinition] = {}
        self._load_library()
        
    def _load_library(self):
        """Load all extended command definitions from library directory."""
        if not self.library_path.exists():
            print(f"Warning: Library path {self.library_path} does not exist")
            return
            
        for json_file in self.library_path.glob('*.json'):
            try:
                with open(json_file, 'r', encoding='utf-8') as f:
                    definition = json.load(f)
                    cmd = ExtendedCommandDefinition(definition)
                    self.commands[cmd.name] = cmd
                    print(f"Loaded extended command: {cmd.name}")
            except Exception as e:
                print(f"Error loading {json_file}: {e}")
    
    def get_command(self, name: str) -> Optional[ExtendedCommandDefinition]:
        """Retrieve an extended command definition by name."""
        return self.commands.get(name)
    
    def list_commands(self) -> List[str]:
        """List all available extended command names."""
        return list(self.commands.keys())


class ExtendedCommandsExpander:
    """
    Main module for expanding extended commands in ЯППИ mission files.
    
    This is the module that sits in the translation pipeline between
    Parameter Clarification and Low-Level Commands modules.
    """
    
    def __init__(self, library_path: str):
        self.library = ExtendedCommandsLibrary(library_path)
        
    def expand_commands(self, commands: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Main entry point: expand all extended commands in command list.
        
        Args:
            commands: List of command dictionaries from Analyzator
            
        Returns:
            List of commands with extended commands expanded
        """
        expanded = []
        
        for command in commands:
            # Each command is like {'command_name': {'param1': value1, ...}}
            for cmd_name, params in command.items():
                # Check if this is an extended command
                ext_cmd_def = self.library.get_command(cmd_name)
                
                if ext_cmd_def:
                    # It's an extended command - expand it
                    print(f"Расширяю команду: {cmd_name}")
                    expanded_steps = ext_cmd_def.expand(params)
                    
                    # Convert expanded steps to command format
                    for step in expanded_steps:
                        # Check if it wraps in event
                        if step.get('event_based'):
                            # Create event structure
                            event_cmd = {
                                'событие': {
                                    'trigger': step['event_trigger'],
                                    'actions': [{step['command']: step['parameters']}]
                                }
                            }
                            expanded.append(event_cmd)
                        else:
                            # Regular command
                            expanded.append({step['command']: step['parameters']})
                        
                    # Recursively expand in case expansions contain other extended commands
                    expanded = self.expand_commands(expanded)
                else:
                    # Not an extended command - pass through
                    expanded.append(command)
                    
        return expanded


# Example usage
if __name__ == "__main__":
    # Initialize expander with library path
    library_path = "./library"
    expander = ExtendedCommandsExpander(library_path)
    
    # List available extended commands
    print("Available extended commands:")
    for cmd in expander.library.list_commands():
        print(f"  - {cmd}")
    
    # Example: manually expand поиск_объекта
    cmd_def = expander.library.get_command("поиск_объекта")
    if cmd_def:
        print(f"\nExpanding '{cmd_def.name}':")
        print(f"Description: {cmd_def.description}")
        
        # Provide parameters
        params = {
            "координаты": [42.5, 131.2],
            "длина": 100,
            "объект": "затонувший_корабль"
        }
        
        # Expand
        expanded = cmd_def.expand(params)
        
        print("\nExpanded to:")
        for i, step in enumerate(expanded, 1):
            print(f"\nStep {i}: {step['command']}")
            print("  Parameters:")
            for param_name, param_value in step['parameters'].items():
                print(f"    {param_name}: {param_value}")
            if step.get('event_based'):
                print(f"  Event Trigger: {step.get('event_trigger')}")
    
    # Example mission file expansion (would be done by main pipeline)
    # mission_code = open('test_mission.yappi', 'r').read()
    # expanded_code = expander.expand_mission_file(mission_code)
    # open('test_mission_expanded.yappi', 'w').write(expanded_code)
