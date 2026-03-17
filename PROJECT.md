# EduRoboSim — Документация проекта

## Обзор

**EduRoboSim** — образовательный 3D-симулятор робототехники для изучения основ программирования, алгоритмизации и физики. Пользователь программирует виртуального робота на языке EduScript и решает задачи на различных уровнях.

## Архитектура

```
EduRoboSim/
├── src/
│   ├── core/                    # Ядро системы
│   │   ├── levelLoader.ts       # Загрузчик YAML-уровней
│   │   ├── robotController.ts   # Контроллер робота (API → физика)
│   │   └── __tests__/           # Тесты ядра
│   ├── interpreter/             # Интерпретатор EduScript
│   │   ├── lexer.ts             # Лексический анализатор
│   │   ├── parser.ts            # Парсер → AST
│   │   ├── vm.ts                # Виртуальная машина
│   │   ├── index.ts             # Публичный API
│   │   └── __tests__/           # Тесты интерпретатора
│   ├── components/              # React-компоненты
│   │   ├── Scene3D.tsx          # 3D-сцена (R3F + Three.js)
│   │   ├── CodeEditor.tsx       # Редактор кода (Monaco)
│   │   ├── Console.tsx          # Консоль вывода
│   │   ├── SensorPanel.tsx      # Панель датчиков
│   │   ├── InstructionsViewer.tsx # Просмотрщик инструкций
│   │   ├── MainMenu.tsx         # Главное меню
│   │   └── SimulatorView.tsx    # Основной вид симулятора
│   ├── store/
│   │   └── gameStore.ts         # Глобальное состояние (Zustand)
│   ├── types/
│   │   └── index.ts             # Типы TypeScript
│   ├── utils/
│   │   └── logger.ts            # Структурированное логирование
│   ├── App.tsx                  # Корневой компонент
│   ├── App.css                  # Глобальные стили
│   └── main.tsx                 # Точка входа
├── public/
│   ├── levels/                  # YAML-уровни
│   │   ├── level_01_basics.yaml
│   │   ├── level_02_sensors.yaml
│   │   └── level_03_maze.yaml
│   └── instructions/            # Markdown-инструкции
│       ├── level_01_basics.md
│       ├── level_02_sensors.md
│       └── level_03_maze.md
├── src-tauri/                   # Tauri/Rust backend
│   ├── src/main.rs              # Команды файловой системы
│   ├── Cargo.toml               # Rust-зависимости
│   └── tauri.conf.json          # Конфигурация Tauri
├── dist/                        # Собранные файлы
├── package.json
├── tsconfig.json
├── vite.config.ts
└── vitest.config.ts
```

## Язык EduScript

### Синтаксис

```python
# Комментарии начинаются с #

# Управление моторами
motor(both, 0.5)         # Оба мотора на 50% скорости
motor(left, -0.3)        # Левый мотор назад на 30%
motor(both, 0.5, 2)     # Двигаться 2 секунды, затем остановиться

# Ожидание
wait(1.5)                # Ждать 1.5 секунды

# Датчики
dist = sensor("distance")  # Дальномер (метры)
enc = sensor("encoder")    # Энкодер (радианы)
angle = sensor("gyro")     # Гироскоп (градусы)

# Вывод
print("Hello, Robot!")

# Переменные
x = 10
y = x + 5

# Условия
if dist < 1.0
  motor(both, 0)
  print("Препятствие!")
else
  motor(both, 0.5)
end

# Циклы
while sensor("distance") > 0.5
  motor(both, 0.3)
  wait(0.1)
end

repeat 5
  motor(both, 1)
  wait(1)
  motor(both, 0)
  wait(0.5)
end

# Функции
function drive_forward(seconds)
  motor(both, 0.5)
  wait(seconds)
  motor(both, 0)
end

drive_forward(2)

# Арифметика
result = (10 + 5) * 2 - 3 / 1.5

# Логические операторы
if dist < 2.0 and angle > 45
  print("Условие выполнено")
end
```

### Ключевые слова

| Ключевое слово | Описание |
|---|---|
| `motor` | Управление моторами |
| `sensor` | Чтение датчика |
| `wait` | Ожидание |
| `print` | Вывод в консоль |
| `if` / `else` / `end` | Условный оператор |
| `while` / `end` | Цикл while |
| `repeat` / `end` | Цикл repeat N раз |
| `function` / `end` | Определение функции |
| `return` | Возврат значения |
| `and` / `or` / `not` | Логические операторы |
| `true` / `false` | Булевы значения |

## Физическая модель

- **Дифференциальный привод**: два независимых мотора
- **Кинематика**: `linearVel = (left + right) / 2 * maxSpeed`
- **Поворот**: `angularVel = (right - left) / wheelBase`
- **Сенсоры**: виртуальные датчики (дальномер, энкодер, гироскоп)

## Уровни

### Уровень 1: Основы движения
Простая площадка с целью. Научитесь управлять моторами.

### Уровень 2: Работа с датчиками
Препятствия на пути. Используйте датчик дальномера для их обнаружения.

### Уровень 3: Лабиринт
Сложный лабиринт. Требует комбинации датчиков, логики и функций.

## Сборка и запуск

### Веб-версия (без Tauri)
```bash
# Установка зависимостей
npm install

# Запуск dev-сервера
cd /c/projects/edurobosim && npm run dev

# Сборка production
cd /c/projects/edurobosim && npm run build
```

### Desktop (Tauri)
```bash
npm run tauri dev    # Dev режим
npm run tauri build  # Сборка .exe
```

### Тесты
```bash
cd /c/projects/edurobosim && npx tsx src/interpreter/__tests__/run-tests.ts
```

> **Примечание**: На VMware-диске Z: Vite не может корректно обработать пути. Используйте C: диск для сборки.

## Технологический стек

| Технология | Назначение |
|---|---|
| React 18 | UI-фреймворк |
| TypeScript | Типобезопасность |
| Three.js + R3F | 3D-рендеринг |
| Cannon-es | Физический движок |
| Monaco Editor | Редактор кода |
| Zustand | Глобальное состояние |
| Tauri | Desktop-обёртка |
| js-yaml | Парсинг YAML |
| react-markdown | Рендеринг Markdown |
| Vite | Сборка |
| Vitest | Тестирование |

## Цветовая палитра

| Элемент | Цвет | Hex |
|---|---|---|
| Пол | Серый | `#808080` |
| Стена | Тёмно-синий | `#2c3e50` |
| Рампа | Оранжевый | `#e67e22` |
| Триггер | Зелёный | `#27ae60` |
| Робот | Жёлтый | `#f1c40f` |
| Препятствие | Красный | `#e74c3c` |

## Лицензия

MIT — Выпускная квалификационная работа, 2025-2026
