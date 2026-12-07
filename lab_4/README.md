# Лабораторна робота №4

## Тема

Аутентифікація (JWT), рольова модель контролю доступу (RBAC) та автоматизоване тестування у CI.

## Мета роботи

Інтегрувати безсесійну аутентифікацію на основі JSON Web Tokens (JWT), реалізувати хешування паролів за допомогою Argon2id, розмежувати права доступу користувачів та автоматизувати тестування застосунку з PostgreSQL у GitHub Actions.

## Індивідуальне завдання

**Виконав:** Місюрко Мар'ян  
**Група:** ІО-44

Застосунок є продовженням [лабораторної роботи №3](../lab_3). Збережено варіант №3 — рахунки користувачів (Account), поповнення балансу та списання коштів при створенні витрати. У четвертій лабораторній ці операції додатково захищено відповідно до ролі та власника ресурсу.

## Використані технології

- Node.js 22, JavaScript (CommonJS), npm
- Express.js 5, PostgreSQL 16, Sequelize ORM 6 та Sequelize CLI 6
- pg, pg-hstore, Zod 4
- Argon2id, jsonwebtoken (JWT HS256)
- Docker та Docker Compose
- ESLint 9, Node.js Test Runner (`node:test`)
- Bruno OpenCollection, GitHub Actions

## Структура проєкту

```text
lab_4/
├── .dockerignore
├── .env.example
├── Dockerfile
├── docker-compose.yaml
├── eslint.config.mjs
├── package.json
├── package-lock.json
├── server.js
├── scripts/
│   └── createAdmin.js
├── src/
│   ├── database.js
│   ├── config/
│   │   ├── auth.js
│   │   └── database.js
│   ├── dto/index.js
│   ├── middleware/
│   │   ├── authenticate.js
│   │   ├── authorize.js
│   │   └── errorHandler.js
│   ├── migrations/
│   ├── models/
│   │   ├── User.js
│   │   ├── Category.js
│   │   ├── Record.js
│   │   ├── Account.js
│   │   └── index.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── health.js
│   │   ├── users.js
│   │   ├── categories.js
│   │   ├── records.js
│   │   └── accounts.js
│   ├── schemas/index.js
│   └── security/
│       ├── admin.js
│       ├── password.js
│       └── token.js
├── tests/
│   ├── helpers/api.js
│   ├── password.test.js
│   ├── token.test.js
│   ├── rbac.test.js
│   ├── healthcheck.test.js
│   ├── auth.e2e.test.js
│   ├── access.e2e.test.js
│   ├── concurrency.test.js
│   └── security.e2e.test.js
├── bruno_collection/
└── README.md
```

Конфігурація CI: [.github/workflows/lab_4-ci.yml](../.github/workflows/lab_4-ci.yml).

| Модуль | Призначення |
|---|---|
| `src/config/auth.js` | Налаштування JWT та допустимі ролі |
| `src/security/password.js` | Хешування і перевірка паролів |
| `src/security/token.js` | Створення і верифікація Access JWT |
| `src/security/admin.js` | Блокування адміністративних операцій та захист останнього адміністратора |
| `src/middleware/authenticate.js` | Перевірка Bearer JWT та актуального стану користувача |
| `src/middleware/authorize.js` | Перевірка ролі |
| `src/routes/` | HTTP-маршрути, перевірки власності та бізнес-логіка |
| `src/schemas/`, `src/dto/` | Валідація запитів і формування відповідей |
| `scripts/createAdmin.js` | Початкове призначення адміністратора через локальне середовище |
| `tests/` | Модульні, E2E, інтеграційні тести та перевірки безпеки |

## Архітектура застосунку

```mermaid
flowchart LR
    Client[HTTP-клієнт] --> API[Express API]
    API --> Public[Register / Login / Healthcheck]
    API --> Auth[authenticate]
    Auth --> RBAC[authorize / перевірка власності]
    RBAC --> Routes[Маршрути ресурсів]
    Public --> Logic[Валідація та бізнес-логіка]
    Routes --> Logic
    Auth --> ORM[Sequelize]
    Logic --> ORM
    ORM --> DB[(PostgreSQL)]
```

Публічні маршрути не потребують JWT. Для захищених маршрутів спочатку перевіряється токен, потім роль та, за потреби, власник ресурсу. Відповіді формуються через DTO. Сервер не зберігає HTTP-сесії, але перевіряє поточну роль і версію токена в БД.

## Модель даних

| Таблиця | Поля |
|---|---|
| users | id, name, username, password_hash, role, token_version |
| categories | id, name, user_id |
| records | id, user_id, category_id, created_at, amount |
| accounts | id, user_id, balance |

У `users` поле `username` є унікальним, `password_hash` має тип VARCHAR(255), `role` — VARCHAR(20) з обмеженням на три допустимі ролі, `token_version` — INTEGER NOT NULL DEFAULT 0 з CHECK на невід'ємність. Поле `categories.user_id` допускає NULL для глобальних категорій.

```mermaid
erDiagram
    USERS o|--o{ CATEGORIES : owns
    USERS ||--o{ RECORDS : has
    CATEGORIES ||--o{ RECORDS : contains
    USERS ||--o| ACCOUNTS : owns
    USERS {
        INTEGER id PK
        VARCHAR_100 name
        VARCHAR_100 username UK
        VARCHAR_255 password_hash
        VARCHAR_20 role
        INTEGER token_version
    }
    CATEGORIES {
        INTEGER id PK
        VARCHAR_100 name
        INTEGER user_id FK "nullable"
    }
    RECORDS {
        INTEGER id PK
        INTEGER user_id FK
        INTEGER category_id FK
        TIMESTAMPTZ created_at
        DECIMAL_12_2 amount
    }
    ACCOUNTS {
        INTEGER id PK
        INTEGER user_id FK, UK
        DECIMAL_12_2 balance
    }
```

Для зовнішніх ключів використано каскадне оновлення та видалення. Видалення користувача видаляє його рахунок, витрати та персональні категорії. Видалення категорії видаляє пов'язані витрати. Глобальна категорія не має власника. Видалення витрати не відновлює баланс рахунку.

## Міграції

| Міграція | Призначення |
|---|---|
| 20261207000100-create-users.js | Створення users |
| 20261207000200-create-categories.js | Створення categories |
| 20261207000300-create-records.js | Створення records |
| 20261207000400-create-accounts.js | Створення accounts |
| 20261207000500-add-user-authentication.js | username, password_hash, role та обмеження ролей |
| 20261207000600-add-category-owner.js | Власник категорії, зовнішній ключ та індекс |
| 20261207000700-add-token-version.js | Версія JWT та CHECK |

Міграції виконуються автоматично перед запуском сервера. Для нової БД застосовуються всі сім міграцій. П'ята міграція розрахована на порожню таблицю users; перенесення наявних користувачів з БД Lab 3 потребувало б окремого заповнення обов'язкових полів. Lab 4 використовує власну базу даних та volume.

## Аутентифікація

### Реєстрація та зберігання паролів

`POST /register` приймає `name`, `username`, `password`. Логін нормалізується до нижнього регістру; дозволені латинські літери, цифри, `_`, `.` та `-`, довжина 3–100 символів. Пароль має довжину 12–128 символів. Зайві поля реєстрації не приймаються.

```json
{
    "name": "Marian",
    "username": "marian_test",
    "password": "ExamplePassword123!"
}
```

Пароль у прикладі умовний. Перед збереженням застосовується Argon2id з параметрами memoryCost = 19456 KiB, timeCost = 2, parallelism = 1. Сіль генерується бібліотекою. У БД зберігається хеш, а не відкритий пароль. Користувач із роллю `user` та рахунок з балансом 0 створюються в одній транзакції.

Приклад відповіді HTTP 201:

```json
{
    "id": 1,
    "name": "Marian",
    "username": "marian_test",
    "role": "user"
}
```

### Вхід та JWT

`POST /login` приймає `username` та `password`. Пароль перевіряється через Argon2. За правильних облікових даних повертається HTTP 200 з полями `access_token` та `token_type` (`Bearer`). За неправильних — HTTP 401.

Захищені маршрути потребують заголовка:

```http
Authorization: Bearer <Access JWT>
```

| JWT claim | Призначення |
|---|---|
| sub | ID користувача |
| roles | Масив з однією актуальною роллю |
| token_version | Версія токена |
| iss, aud | Видавець та аудиторія |
| iat, exp | Час створення та завершення дії |

Використовується HS256. Ключ передається через `JWT_SECRET_KEY` (64 hex-символи, 32 байти). Термін дії за замовчуванням — 900 секунд. Верифікація перевіряє підпис, алгоритм, issuer, audience, час та структуру claims. Додатково з БД перевіряються існування користувача, роль і версія токена.

### Відкликання токенів

Після фактичної зміни ролі `token_version` збільшується на 1. Попередні JWT відхиляються з HTTP 401 навіть після повернення попередньої ролі. Повторне встановлення тієї самої ролі не змінює версію. Видалення користувача також унеможливлює подальше використання його токенів. Для отримання нового JWT необхідно повторити логін.

## Рольова модель контролю доступу (RBAC)

| Роль | Права |
|---|---|
| user | Власний профіль, категорії, витрати та рахунок; читання глобальних категорій |
| auditor | Читання даних усіх користувачів без права зміни захищених ресурсів |
| admin | Адміністративні операції, читання та зміна ресурсів, керування ролями і глобальними категоріями |

### Матриця доступу до REST API

| Метод і маршрут | user | auditor | admin |
|---|---|---|---|
| POST /register | Публічний | Публічний | Публічний |
| POST /login | Публічний | Публічний | Публічний |
| GET /healthz/live | Публічний | Публічний | Публічний |
| GET /healthz/ready | Публічний | Публічний | Публічний |
| GET /users | 403 | Усі | Усі |
| GET /user/:user_id | Власний | Усі | Усі |
| PATCH /user/:user_id/role | 403 | 403 | Дозволено |
| DELETE /user/:user_id | 403 | 403 | Дозволено |
| GET /category | Власні та глобальні | Усі | Усі |
| POST /category | Власна | 403 | Власна |
| POST /category/global | 403 | 403 | Дозволено |
| DELETE /category/:category_id | Власна персональна | 403 | Усі |
| POST /record | Власна | 403 | Для будь-якого користувача |
| GET /record/:record_id | Власна | Усі | Усі |
| GET /record?user_id=X&category_id=Y | Власні | Усі | Усі |
| DELETE /record/:record_id | Власна | 403 | Усі |
| GET /account/:user_id | Власний | Усі | Усі |
| POST /account/:user_id/top-up | Власний | 403 | Усі |

Спроба звичайного користувача звернутися до чужих ресурсів повертає 404. Видалення глобальної категорії звичайним користувачем повертає 403. Під час створення витрати категорія повинна бути глобальною або належати власнику витрати, навіть якщо операцію виконує адміністратор.

Фільтрація витрат вимагає щонайменше одного параметра `user_id` або `category_id`. Для `user` фільтр власника додається автоматично. За відсутності параметрів повертається HTTP 400.

### Захист останнього адміністратора

Зміна ролі та видалення користувачів виконуються у транзакції з `pg_advisory_xact_lock(404001)`. Після отримання блокування повторно перевіряється актуальний адміністративний доступ ініціатора. Якщо операція залишить систему без адміністратора, повертається HTTP 409. Початкове призначення адміністратора використовує те саме блокування.

## Бізнес-логіка рахунків

Поповнення (`POST /account/:user_id/top-up`) приймає `{"amount": 1000}`. Для створення витрати (`POST /record`) передаються `user_id`, `category_id`, `amount`. Значення сум повинні бути додатними, з точністю до двох десяткових знаків. Суми зберігаються як DECIMAL(12,2), обчислення виконуються у цілих сотих частинах грошової одиниці.

Поповнення та списання використовують транзакції з блокуванням рядка рахунку `FOR UPDATE`. За недостатнього балансу витрата не створюється, повертається HTTP 400 `insufficient_funds`. При поповненні на 1000 та витраті 250.50 баланс становить 749.50.

### HTTP-статуси

| Статус | Призначення |
|---|---|
| 200 OK | Читання, логін, зміна ролі, поповнення |
| 201 Created | Реєстрація, створення категорії або витрати |
| 204 No Content | Успішне видалення |
| 400 Bad Request | Некоректні дані або недостатність коштів |
| 401 Unauthorized | Некоректні облікові дані, відсутній або недійсний JWT |
| 403 Forbidden | Недостатні права ролі |
| 404 Not Found | Ресурс не знайдено або він чужий для user |
| 409 Conflict | Дубльований логін або спроба залишити систему без адміністратора |
| 503 Service Unavailable | База даних недоступна при readiness-перевірці |

## Інструкція з запуску

Необхідні Git, Docker, Docker Compose та Node.js 22 з npm. Команди виконуються з кореня репозиторію, якщо не вказано інше.

```powershell
cd lab_4
```

Створити `.env` лише якщо його ще немає. Наступний приклад PowerShell генерує локальні випадкові секрети:

```powershell
if (-not (Test-Path .env)) {
    $dbPassword = node -e "console.log(require('node:crypto').randomBytes(24).toString('hex'))"
    $jwtSecret = node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
    @(
        "POSTGRES_DB=expense_lab4"
        "POSTGRES_USER=expense_user"
        "POSTGRES_PASSWORD=$dbPassword"
        "JWT_SECRET_KEY=$jwtSecret"
        "JWT_EXPIRES_IN=900"
    ) | Set-Content .env -Encoding ASCII
}
```

| Змінна | Призначення |
|---|---|
| POSTGRES_DB | Назва БД (`expense_lab4`) |
| POSTGRES_USER | Користувач БД (`expense_user`) |
| POSTGRES_PASSWORD | Локальний пароль PostgreSQL |
| JWT_SECRET_KEY | 64 hex-символи |
| JWT_EXPIRES_IN | Термін дії JWT в секундах, за замовчуванням 900 |
| API_PORT | Порт на хості, за замовчуванням 8084 |

Файл `.env` ігнорується Git. Не змінювати пароль існуючої БД шляхом простого перезапису `.env`.

```powershell
npm ci
docker compose up -d --build
docker compose ps
curl.exe --fail --retry 30 --retry-all-errors --retry-delay 2 --max-time 5 http://127.0.0.1:8084/healthz/ready
docker compose exec -T api npm run db:migrate:status
```

API працює на `http://127.0.0.1:8084` (8080 всередині контейнера). PostgreSQL доступна лише у внутрішній мережі Docker. Дані зберігаються в іменованому volume `postgres_data` проєкту `backend-lab-4`.

### Створення першого адміністратора

На чистій БД зареєструвати користувача і призначити йому роль через локальний скрипт. У PowerShell:

```powershell
$baseUrl = "http://127.0.0.1:8084"
$adminUsername = "admin_" + [guid]::NewGuid().ToString("N").Substring(0, 8)
$adminPassword = node -e "console.log(require('node:crypto').randomBytes(24).toString('hex'))"
$body = @{
    name = "Administrator"
    username = $adminUsername
    password = $adminPassword
} | ConvertTo-Json
$admin = Invoke-RestMethod -Method Post -Uri "$baseUrl/register" -ContentType "application/json" -Body $body -ErrorAction Stop
docker compose exec -T api npm run create:admin -- $adminUsername
```

Скрипт відхиляє повторне початкове призначення, якщо адміністратор уже існує. У такому разі потрібно використовувати його наявні облікові дані. Зберегти згенерований пароль у безпечному локальному сховищі, не в Git. Змінні PowerShell існують до завершення сесії.

### Перевірка захищеного маршруту

```powershell
$loginBody = @{
    username = $adminUsername
    password = $adminPassword
} | ConvertTo-Json
$login = Invoke-RestMethod -Method Post -Uri "$baseUrl/login" -ContentType "application/json" -Body $loginBody -ErrorAction Stop
$headers = @{ Authorization = "Bearer $($login.access_token)" }
Invoke-RestMethod -Uri "$baseUrl/users" -Headers $headers
```

### Зупинка застосунку

```powershell
docker compose down
```

Звичайна зупинка зберігає дані PostgreSQL. `docker compose down -v` видаляє також volume, тому використовується тільки для окремого тимчасового тестового середовища або свідомого повного очищення БД.

## Автоматизоване тестування

Для модульних тестів запуск API не потрібен. Для HTTP-тестів потрібні запущений API та облікові дані тестового адміністратора.

```powershell
npm ci
npm run lint
npm run test:unit
```

Після підготовки тестової БД та адміністратора:

```powershell
$env:TEST_ADMIN_USERNAME = $adminUsername
$env:TEST_ADMIN_PASSWORD = $adminPassword
npm run test:e2e
npm run test:integration
```

Тести створюють тимчасових користувачів і видаляють їх після завершення. `BASE_URL` за замовчуванням дорівнює `http://127.0.0.1:8084`.

| Група тестів | Кількість | Призначення |
|---|---:|---|
| Password | 4 | Хешування, верифікація, різні солі |
| JWT | 11 | Конфігурація, підпис, claims, строк дії, версія |
| RBAC | 5 | Перевірка ролей та відсутності аутентифікації |
| Healthcheck | 4 | Liveness, фіксований час, доступність БД |
| E2E | 22 | Реєстрація, логін, три ролі, ізоляція ресурсів |
| Integration | 1 | Конкурентні поповнення та списання |
| Security | 3 | Відкликання JWT та захист останнього адміністратора |
| Усього | 50 | |

E2E містять 20 підсценаріїв і два батьківські тести. У healthcheck.test.js час фіксується через MockTimers на 2026-10-05T12:00:00.000Z.

Інтеграційний тест паралельно поповнює рахунок на 60 і 40, після чого надсилає дві витрати по 80. Очікується один HTTP 201, один HTTP 400 і кінцевий баланс 20.

Повний запуск `npm run test:security` виконується лише на ізольованій тестовій БД з `TEST_ISOLATED_DB=1` та єдиним початковим адміністратором із префіксом `security_`. Без цього прапорця два деструктивні сценарії пропускаються. Для відтворення повної перевірки без ризику для локальних даних можна використати ручний запуск workflow GitHub Actions.

Після локальних тестів:

```powershell
Remove-Item Env:TEST_ADMIN_USERNAME -ErrorAction SilentlyContinue
Remove-Item Env:TEST_ADMIN_PASSWORD -ErrorAction SilentlyContinue
```

## Тестування API у Bruno

Колекція: [bruno_collection](./bruno_collection), назва в Bruno — `Lab_4_tex`.

| Група | HTTP-запити |
|---|---:|
| Healthcheck | 2 |
| Auth | 15 |
| Users | 7 |
| Categories | 9 |
| Accounts | 8 |
| Records | 18 |
| Cleanup | 9 |
| Усього | 68 |

Базову адресу задано змінною `baseUrl`. JWT адміністратора, звичайних користувачів та аудитора, а також ID створених ресурсів зберігаються у runtime-змінних. Для кожного запуску потрібно передавати унікальний суфікс і пароль тестових користувачів.

Запуск через CLI з директорії `lab_4` після готовності API та адміністратора:

```powershell
$env:TEST_ADMIN_USERNAME = $adminUsername
$env:TEST_ADMIN_PASSWORD = $adminPassword
$env:BRUNO_TEST_SUFFIX = [guid]::NewGuid().ToString("N").Substring(0, 12)
$env:BRUNO_TEST_PASSWORD = node -e "console.log(require('node:crypto').randomBytes(24).toString('hex'))"
try {
    Push-Location bruno_collection
    try {
        npx --yes --package @usebruno/cli bru run --bail
        if ($LASTEXITCODE -ne 0) { throw "Bruno tests failed" }
    } finally {
        Pop-Location
    }
} finally {
    Remove-Item Env:TEST_ADMIN_USERNAME, Env:TEST_ADMIN_PASSWORD, Env:BRUNO_TEST_SUFFIX, Env:BRUNO_TEST_PASSWORD -ErrorAction SilentlyContinue
}
```

Для GUI відкрити `lab_4/bruno_collection` через Open Collection. Створити в корені колекції окремий локальний `.env` з чотирма змінними, зазначеними вище, використовуючи актуальні облікові дані адміністратора та новий випадковий суфікс і пароль. Перезапустити Bruno, перевірити Login Administrator (HTTP 200), запустити всю колекцію послідовно. Після тестування видалити цей `.env`. Він виключений з Git.

Наприкінці успішного запуску Cleanup видаляє тимчасові ресурси. Якщо виконання зупинено раніше, тестові записи можуть залишитися; не видаляти наявні дані навмання. Повний повторний запуск потребує нового суфікса.

## GitHub Actions

![CI](https://github.com/Mars-back/Backend/actions/workflows/lab_4-ci.yml/badge.svg)

Workflow запускається при push або pull request до main зі змінами в lab_4 чи файлі workflow. Доступний ручний запуск. Усі секрети тестового середовища генеруються під час job та маскуються в логах.

Етапи CI: встановлення залежностей, ESLint, модульні тести, запуск Docker Compose з PostgreSQL, перевірка міграцій, створення адміністратора, E2E, конкурентні транзакції, Bruno, Security Tests, перевірка очищення та видалення тестового volume.

Результат запуску від 07.12.2026, коміт `b4c8390`:

| Перевірка | Результат |
|---|---:|
| Unit Tests | 24/24 |
| E2E Tests | 22/22 |
| Integration Tests | 1/1 |
| Security Tests | 3/3 |
| Bruno HTTP-запити | 68/68 |
| Bruno Tests | 158/158 |
| Міграції | 7/7 |
| Кінцева кількість users / accounts / categories / records | 1 / 1 / 0 / 0 |
| CI | Success |

[Успішний запуск CI](https://github.com/Mars-back/Backend/actions/runs/47741585361). [Історія запусків](https://github.com/Mars-back/Backend/actions/workflows/lab_4-ci.yml).

## Обмеження

У `package.json` за допомогою overrides оновлено транзитивну залежність Sequelize `uuid` до 11.1.1. Після зміни пройшли всі 50 тестів. На момент підтвердженого запуску `npm audit` залишалося п'ять записів середнього рівня в дереві залежностей Sequelize CLI. Примусове пониження версій ORM та CLI не застосовувалося через ризик несумісності. Версія Bruno CLI при запуску через npx не зафіксована.

Застосунок призначено для навчального локального використання. Для виробничого розгортання потрібні HTTPS, обмеження спроб входу, окрема політика керування секретами та оновлення залежностей. Зміна ролі відкликає старі JWT для наступних перевірок, але не перериває автоматично всі запити, які вже виконуються. Refresh Token не реалізовано.

## Висновок

У лабораторній роботі реалізовано реєстрацію, хешування паролів Argon2id, видачу та перевірку Access JWT і розмежування доступу за трьома ролями. Захищено персональні категорії, витрати та рахунки, збережено транзакційну бізнес-логіку попередньої лабораторної. Додано версіонування JWT і захист останнього адміністратора. Коректність реалізації перевірено модульними, E2E, інтеграційними тестами та колекцією Bruno. Автоматичний запуск у GitHub Actions з чистою PostgreSQL завершився успішно.
