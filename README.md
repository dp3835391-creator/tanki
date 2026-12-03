# T-80BVM · дуэль на Three.js

Танковая дуэль 1×1 в браузере: вы против бота на T-80BVM. Кто первым нанесёт 15 попаданий — тот и прав. Никаких сборок и установки — чистый Three.js + WebGL.

**Играть:** https://dp3835391-creator.github.io/tanki/ (после включения GitHub Pages — см. ниже)

## Управление

| Клавиша | Действие |
|---|---|
| `W` / `S` | вперёд / назад |
| `A` / `D` | поворот корпуса |
| `ЛКМ` | выстрел |
| `ПКМ` | прицел (камера следует за курсором) |
| `Колесо` | кратность зума 1–4× |
| `R` | перезапуск боя |

## Локальный запуск

Вариант 1 — двойной клик по `start.bat` (Windows): сам найдёт Node.js, при отсутствии возьмёт локальный Node из `%USERPROFILE%\Documents\tools\`, в крайнем случае поднимет `python -m http.server`.

Вариант 2 — вручную:

```bash
node server.js          # http://127.0.0.1:8181
# или
python -m http.server 8181 --bind 127.0.0.1
```

Прямое открытие `index.html` двойным кликом не сработает: браузер блокирует загрузку `.glb` с `file://`.

## Состав

| Файл | Что это |
|---|---|
| `index.html` | разметка HUD/экранов + importmap на three.js r160 (CDN jsDelivr) |
| `main.js` | вся игра: управление, баллистика, бот, HUD (~990 строк) |
| `t80bvm_rigged.glb` | модель танка (21,5 МБ) |
| `server.js` | статический сервер на Node (порт 8181, авто-подбор порта) |
| `start.bat` | запуск одним кликом с fallback на Python |

## Про модель

`t80bvm_rigged.glb` оптимизирован через [gltf-transform](https://github.com/donmccurdy/glTF-Transform) (`dedup → prune → resize 2048 → webp q85 → quantize`): исходник 59,3 МБ → **21,5 МБ** (текстуры WebP ~5,4 МБ, геометрия KHR_mesh_quantization ~15,9 МБ). Оба расширения поддерживаются three.js r160 нативно, декодеры не нужны. `main.js` при этом не менялся.

## GitHub Pages

1. Settings → Pages → Build and deployment → Source: **Deploy from a branch**.
2. Branch: `main` / `/ (root)` → Save.
3. Через минуту игра будет по адресу `https://dp3835391-creator.github.io/tanki/`.
