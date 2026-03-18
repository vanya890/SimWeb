# Уровень 3: Лабиринт

## Задача
Пройдите через лабиринт до цели в правом верхнем углу.

## Стратегия
Этот уровень требует комбинации:
1. Использования датчика дальномера для обнаружения стен
2. Логики принятия решений (if/else)
3. Поворотов для навигации

## Пример: алгоритм «правой руки»

```eduscript
function turn_right() {
  motor(left, 0.3)
  motor(right, -0.3)
  wait(0.5)
  motor(both, 0)
}

function turn_left() {
  motor(left, -0.3)
  motor(right, 0.3)
  wait(0.5)
  motor(both, 0)
}

function move_forward(duration) {
  motor(both, 0.4)
  wait(duration)
  motor(both, 0)
}

function wall_ahead() {
  dist = sensor("front")
  return dist < 1.0
}

# Основной цикл
repeat 30 {
  if wall_ahead() {
    turn_left()
  } else {
    move_forward(0.3)
    turn_right()
  }
}

print("Лабиринт пройден!")
```

## Подсказки
- Маленькие шаги лучше одного длинного
- Используйте `repeat` для ограничения количества итераций
- Функции помогают структурировать код
