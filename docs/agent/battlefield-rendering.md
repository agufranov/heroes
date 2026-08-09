# Поле боя: геометрия и анимация

## Единая геометрия гексов

Сетка использует pointy-top hex и odd-r offset: нечётная строка сдвинута вправо на половину ширины клетки. Flat-top polygon несовместим с текущей моделью координат.

Для поля 15×9, которое точно помещается в расчётный grid-box:

```text
hex width       = 100 / (15 + 0.5) = 200/31 ≈ 6.4516129%
hex height      = 100 / (1 + 8*0.75) = 100/7 ≈ 14.2857143%
row step        = 0.75 * height = 75/7 ≈ 10.7142857%
left(x,y)       = (x + 0.5*(y mod 2)) * width
top(x,y)        = y * rowStep
```

CSS clip-path:

```css
polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)
```

`Battle.tsx` использует те же коэффициенты для `hexStyle` и SVG polygon. Нельзя независимо «подгонять на глаз» width/height/step: линии, клики и существа снова разойдутся или наложатся.

## DOM-слои

Поле разделено на:

1. SVG-линии сетки.
2. Неподвижные `.battle-hex` с `.hex-hitbox` для hover/click/targeting.
3. Отдельный `.battle-unit-layer` с живыми стеками.
4. Баннеры, эффекты и модалки выше поля.

Hitbox определяет занятый стек через `stackAt(battle, hex)`, но визуальный stack не вложен в клетку.

## Почему движение раньше не анимировалось

Если stack вложен в hex, при смене position старый child размонтируется и новый монтируется в другом родителе. CSS transition не может интерполировать между ними.

Правильный контракт:

- `.field-stack-anchor` — absolute child unit-layer;
- React key строго `stack.id`, не position/revision/index;
- `left/top/width/height` вычисляются тем же `hexStyle(stack.position)`;
- transition висит на anchor (`left/top`, сейчас 300ms);
- внутренний `.field-stack` отвечает за bobbing/active animation через `transform`;
- flip изображения происходит внутри `UnitSprite`, не на moving wrapper;
- unit-layer имеет `pointer-events: none`, клики остаются на hitbox.

Не задерживать authoritative state ради анимации и не делать механику зависимой от окончания transition. При reconnect первый mount естественно не анимируется. Для смерти базово допустим unmount; полноценная death animation потребует отдельного ghost-слоя.
