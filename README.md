# Дивимось разом — безкоштовний запуск (Render + Neon)

Потрібно 3 безкоштовні акаунти: GitHub (зберігає код), Neon (зберігає акаунти), Render (запускає сайт).

## Крок 1. База для акаунтів (Neon)
1. Відкрий neon.com → Sign up (можна через Google або GitHub).
2. Створи проєкт (Create project), назва будь-яка.
3. Натисни кнопку Connect. З'явиться рядок, що починається з `postgresql://`.
4. Скопіюй його повністю (кнопка Copy) і збережи в нотатки — він потрібен на кроці 3.

## Крок 2. Код на GitHub
1. Розпакуй zip на ноутбуці.
2. github.com → Sign up → New repository → назва `watchparty` → Create repository.
3. Натисни "uploading an existing file".
4. Відкрий розпаковану папку, виділи ВСЕ всередині (server.js, package.json, README.md,
   .gitignore, папку public) і перетягни у вікно браузера. Дочекайся завантаження.
   Якщо не видно файлу .gitignore — не страшно, він не обов'язковий.
5. Внизу натисни Commit changes.

## Крок 3. Запуск (Render)
1. render.com → Get Started → увійди через GitHub, дозволь доступ до репозиторію.
2. New + → Web Service → вибери репозиторій `watchparty`.
3. Заповни:
   - Language: Node
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Instance Type: Free
4. Знайди розділ Environment Variables → Add Environment Variable:
   - Key: `DATABASE_URL`
   - Value: рядок із Neon (крок 1)
5. Create Web Service. Зачекай 2–5 хвилин, у Logs має з'явитись
   "Акаунти зберігаються в базі даних (Postgres)".
6. Угорі сторінки сервісу буде адреса `https://….onrender.com` — це твій сайт.

## Користування
- Безкоштовний сервіс засинає через 15 хв без відвідувачів. Перше відкриття після сну — до хвилини.
- Акаунти не зникають. Кімнати (в пам'яті) після сну треба створити заново.
- Мікрофон працює, бо адреса https.

## Якщо щось не працює
Render → твій сервіс → Logs. Скопіюй останні рядки з помилкою і покажи Claude.
