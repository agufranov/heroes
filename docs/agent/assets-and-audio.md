# Графика и звук

## Спрайты существ

Растровые sheets находятся в `apps/web/src/assets/units` и импортируются только web-клиентом:

```text
dawn.webp  grove.webp  ember.webp  grave.webp  forge.webp  tide.webp
```

Контракт каждого sheet:

- 1536×576;
- одна строка из четырёх кадров по 384×576 без gutters;
- tier 1..4 соответствует колонкам 0..3;
- `background-size: 400% 100%`;
- CSS position: `0%`, `33.333333%`, `66.666667%`, `100%`.

Важно: CSS background percentage — процент выравнивания, поэтому `0/-100/-200/-300%` здесь неверно.

`UnitSprite.tsx` — единая точка crop/facing/fallback. Варианты: `field`, `medallion`, `compact`, `roster`. URL не добавлять в `packages/game`: достаточно `creature.faction` и `tier`.

Исходные фигуры в sheets в норме смотрят вправо. Исключение: `dawn-griffin` нарисован в исходнике влево и входит в `LEFT_FACING_SOURCE_ART`; компонент инвертирует запрошенное направление. Не удалять этот special case, иначе грифон снова развернётся задом к противнику.

Flip применяется к `.unit-sprite__art`, не к `.field-stack`, иначе он конфликтует с движением и active animation. Пока sheet грузится или при ошибке показывается glyph fallback; нельзя держать glyph постоянно под прозрачным PNG/WebP, он будет просвечивать.

## Фон поля

`apps/web/src/assets/battlefield-valley.png` — текущий оригинальный растровый фон. Сетка поверх фона должна оставаться различимой, но не заливать каждую клетку плотным цветом.

## Музыка

Все аудиофайлы находятся в `apps/web/src/assets/sounds` и централизованно управляются `apps/web/src/audio/gameAudio.ts`.

Привязка:

- `33 - Main Theme.mp3` — зацикленная тема lobby;
- `26..29 - Combat I..IV.mp3` — случайный зацикленный трек при входе в бой;
- `07 - Battle Victory.mp3` — победа игрока;
- `04 - Battle Defeat.mp3` — обычное поражение;
- `05 - Battle Retreat.mp3` — подтверждённый выход через кнопку назад;
- `06 - Battle Surrender.mp3` — подтверждённая сдача через кнопку с флагом.

Audio manager гарантирует один music stream: при смене сцены старый трек останавливается. Mute хранится в `localStorage` под `ironbound.audio-muted` и доступен в lobby и battle.

Lobby theme критична для perceived startup: `index.html` preload-ит тот же Vite asset с высоким приоритетом ещё до выполнения React bundle. Не переносить этот preload за динамический import. Audio manager устанавливает pointer/key unlock listeners синхронно до первой попытки `play()`, чтобы не потерять первый пользовательский жест, пока браузер асинхронно отклоняет autoplay.

Браузер может запретить autoplay до первого пользовательского жеста. Менеджер сохраняет желаемый трек и повторяет `play()` на первом pointer/key event. Это нормальное ограничение браузера; не показывать системный prompt и не считать его отсутствием интеграции.

В текущем наборе нет отдельных звуков шага, удара или заклинания. Не притворяться, что они есть, и не использовать финальные музыкальные cues как SFX. Новые эффекты добавлять через тот же менеджер с ограниченным polyphony/пулом Audio.
