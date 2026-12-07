# Лабораторна робота №3

## Тема

Інтеграція PostgreSQL, ORM, міграцій, валідації та варіанти бізнес-логіки.

## Мета роботи

Перетворити In-Memory застосунок другої лабораторної роботи на персистентний серверний застосунок із реляційною базою даних PostgreSQL. Реалізувати ORM-моделі, зв'язки між сутностями, версіоновані міграції, валідацію даних та індивідуальну бізнес-логіку. Оновити колекцію Bruno для перевірки нового функціоналу.

## Індивідуальне завдання

**Група:** ІО-44  
**Порядковий номер у списку групи:** 11

Номер варіанта визначається за формулою:

```text
V = (N % 3) + 1
```

Для розрахунку використано порядковий номер у списку групи замість номера залікової книжки. Підставляємо N = 11:

```text
V = (11 % 3) + 1
V = 2 + 1
V = 3
```

**Варіант №3 — Рахунки користувача (Account).**

Відповідно до завдання необхідно створити сутність Account (id, user_id, balance), реалізувати поповнення рахунку та автоматичне списання коштів під час створення витрати.

У реалізації для кожного нового користувача автоматично створюється один рахунок із початковим балансом 0. Додано отримання інформації про рахунок, поповнення та перевірку достатності коштів перед створенням витрати.

## Використані технології

- Node.js 22
- JavaScript (CommonJS)
- Express.js 5
- PostgreSQL 16
- Sequelize ORM 6 та Sequelize CLI 6
- pg та pg-hstore
- Zod 4
- npm
- Docker та Docker Compose
- ESLint 9
- Bruno OpenCollection
- Node.js Test Runner (`node:test`)
- GitHub Actions

## Структура проєкту

```text
lab_3/
├── .dockerignore
├── .env.example
├── Dockerfile
├── docker-compose.yaml
├── eslint.config.mjs
├── package.json
├── package-lock.json
├── server.js
├── bruno_collection/
│   ├── .gitignore
│   ├── opencollection.yml
│   ├── Healthcheck.yml
│   ├── Users/
│   ├── Categories/
│   ├── Accounts/
│   ├── Records/
│   └── Cleanup/
├── src/
│   ├── database.js
│   ├── config/
│   │   └── database.js
│   ├── dto/
│   │   └── index.js
│   ├── middleware/
│   │   └── errorHandler.js
│   ├── migrations/
│   │   ├── 20261207000100-create-users.js
│   │   ├── 20261207000200-create-categories.js
│   │   ├── 20261207000300-create-records.js
│   │   └── 20261207000400-create-accounts.js
│   ├── models/
│   │   ├── User.js
│   │   ├── Category.js
│   │   ├── Record.js
│   │   ├── Account.js
│   │   └── index.js
│   ├── routes/
│   │   ├── users.js
│   │   ├── categories.js
│   │   ├── records.js
│   │   └── accounts.js
│   └── schemas/
│       └── index.js
├── tests/
│   └── concurrency.test.js
└── README.md
```

Конфігурація CI: [.github/workflows/lab_3-ci.yml](../.github/workflows/lab_3-ci.yml).

Колекція запитів: [bruno_collection](./bruno_collection).

### Призначення основних модулів

| Файл або директорія | Призначення |
|---|---|
| `server.js` | Налаштування Express, підключення маршрутів, перевірка з'єднання з БД та запуск HTTP-сервера |
| `src/config/database.js` | Конфігурація підключення до PostgreSQL через змінні середовища |
| `src/database.js` | Створення екземпляра Sequelize |
| `src/models/` | ORM-моделі та їхні зв'язки |
| `src/migrations/` | Версіоновані зміни структури БД |
| `src/routes/` | REST API та бізнес-логіка |
| `src/schemas/` | Схеми валідації вхідних даних |
| `src/dto/` | Перетворення та валідація даних відповідей API |
| `src/middleware/errorHandler.js` | Централізована обробка помилок |
| `tests/concurrency.test.js` | Інтеграційний тест конкурентних транзакцій |

## Архітектура застосунку

```mermaid
flowchart LR
    Client[Bruno / HTTP-клієнт] --> API[Express API]
    API --> Validation[Zod: валідація запиту]
    Validation --> Routes[Маршрути та бізнес-логіка]
    Routes --> ORM[Sequelize ORM]
    ORM --> DB[(PostgreSQL 16)]
    DB --> ORM
    ORM --> DTO[DTO та валідація відповіді]
    DTO --> Client
```

У другій лабораторній дані зберігалися в масивах. У третій лабораторній модуль `store.js` видалено, а операції з даними виконуються через Sequelize та PostgreSQL.

Перед початком обробки HTTP-запитів застосунок перевіряє підключення до БД за допомогою `sequelize.authenticate()`.

## Інфраструктура бази даних

У Docker Compose визначено два сервіси.

| Сервіс | Призначення | Порт |
|---|---|---|
| api | Node.js та Express | 8080 у контейнері, 8083 на локальному комп'ютері |
| db | PostgreSQL 16 | 5432 у внутрішній мережі Docker |

API доступне за адресою http://127.0.0.1:8083. PostgreSQL не публікує порт на хості: застосунок підключається до сервісу `db` через внутрішню мережу Docker Compose.

Для PostgreSQL налаштовано healthcheck за допомогою `pg_isready`. Сервіс API запускається після переходу бази даних у стан healthy.

Дані PostgreSQL зберігаються в іменованому volume `postgres_data`, підключеному до `/var/lib/postgresql/data`.

### Змінні середовища

Файл `.env.example` містить шаблон налаштувань. Фактичні значення зберігаються у локальному `.env`, який виключено з Git через `.gitignore`.

| Змінна | Призначення |
|---|---|
| POSTGRES_DB | Назва бази даних (`expense_db` у шаблоні) |
| POSTGRES_USER | Користувач БД (`expense_user` у шаблоні) |
| POSTGRES_PASSWORD | Локальний пароль PostgreSQL |

Docker Compose передає застосунку `DB_HOST=db`, `DB_PORT=5432`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` та `PORT=8080`. Налаштування доступу до бази даних не записані безпосередньо в коді.

## Модель даних

У базі даних створено чотири таблиці: `users`, `categories`, `records` та `accounts`.

### User (users)

| Поле | Тип PostgreSQL | Обмеження |
|---|---|---|
| id | INTEGER | PRIMARY KEY, автоінкремент |
| name | VARCHAR(100) | NOT NULL |

### Category (categories)

| Поле | Тип PostgreSQL | Обмеження |
|---|---|---|
| id | INTEGER | PRIMARY KEY, автоінкремент |
| name | VARCHAR(100) | NOT NULL |

### Record (records)

| Поле | Тип PostgreSQL | Обмеження |
|---|---|---|
| id | INTEGER | PRIMARY KEY, автоінкремент |
| user_id | INTEGER | FOREIGN KEY → users.id, NOT NULL |
| category_id | INTEGER | FOREIGN KEY → categories.id, NOT NULL |
| created_at | TIMESTAMP WITH TIME ZONE | NOT NULL, CURRENT_TIMESTAMP за замовчуванням |
| amount | DECIMAL(12,2) | NOT NULL, від 0.01 до 9999999999.99 |

### Account (accounts)

| Поле | Тип PostgreSQL | Обмеження |
|---|---|---|
| id | INTEGER | PRIMARY KEY, автоінкремент |
| user_id | INTEGER | FOREIGN KEY → users.id, UNIQUE, NOT NULL |
| balance | DECIMAL(12,2) | NOT NULL, DEFAULT 0, від 0 до 9999999999.99 |

Для грошових значень використовується `DECIMAL(12,2)`. У бізнес-логіці баланс та сума переводяться в цілі соті частини грошової одиниці для виконання додавання і віднімання. У JSON-відповідях грошові значення повертаються як числа.

### ER-діаграма

```mermaid
erDiagram
    USERS ||--o{ RECORDS : has
    CATEGORIES ||--o{ RECORDS : contains
    USERS ||--o| ACCOUNTS : owns

    USERS {
        INTEGER id PK
        VARCHAR_100 name
    }
    CATEGORIES {
        INTEGER id PK
        VARCHAR_100 name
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

Зв'язки User — Record і Category — Record мають тип один до багатьох (1:N). Для User — Account у Sequelize використовується зв'язок один до одного. Унікальність `accounts.user_id` не дозволяє створити декілька рахунків для одного користувача. На рівні таблиць допускається відсутність рахунку для користувача, але API створює їх разом у транзакції.

Для зовнішніх ключів налаштовано `ON UPDATE CASCADE` та `ON DELETE CASCADE`. Видалення користувача видаляє його рахунок та пов'язані витрати. Видалення категорії видаляє пов'язані з нею витрати.

## Міграції бази даних

Для версіонування схеми використовується Sequelize CLI. Міграції зберігаються в `src/migrations/`.

| Міграція | Призначення |
|---|---|
| 20261207000100-create-users.js | Створення таблиці users |
| 20261207000200-create-categories.js | Створення таблиці categories |
| 20261207000300-create-records.js | Створення records, зовнішніх ключів та CHECK для amount |
| 20261207000400-create-accounts.js | Створення accounts, унікального user_id та CHECK для balance |

Кожна міграція містить методи `up` та `down`. Sequelize CLI зберігає інформацію про застосовані міграції в таблиці `SequelizeMeta`.

У Dockerfile визначено команду запуску:

```dockerfile
CMD ["sh", "-c", "npm run db:migrate && exec node server.js"]
```

Спочатку застосовуються ще не виконані міграції, а після їх успішного завершення запускається сервер. Якщо міграція завершується помилкою, API не запускається.

Для ручної перевірки стану міграцій із директорії `lab_3` після запуску контейнерів:

```bash
docker compose exec api npm run db:migrate:status
```

Для застосування ще не виконаних міграцій вручну:

```bash
docker compose exec api npm run db:migrate
```

Після першого успішного запуску всі чотири міграції повинні мати статус `up`.

## Реалізація REST API

Збережено маршрути другої лабораторної та додано маршрути для рахунків.

### Users

| Метод | Маршрут | Призначення | HTTP-статус |
|---|---|---|---|
| GET | /users | Отримання всіх користувачів | 200 |
| GET | /user/:user_id | Отримання користувача за ID | 200 |
| POST | /user | Створення користувача та його рахунку | 201 |
| DELETE | /user/:user_id | Видалення користувача | 204 |

Приклад запиту POST /user:

```json
{
    "name": "Marian"
}
```

Приклад відповіді:

```json
{
    "id": 1,
    "name": "Marian"
}
```

### Categories

| Метод | Маршрут | Призначення | HTTP-статус |
|---|---|---|---|
| GET | /category | Отримання всіх категорій | 200 |
| POST | /category | Створення категорії | 201 |
| DELETE | /category/:category_id | Видалення категорії | 204 |

Приклад запиту POST /category:

```json
{
    "name": "Food"
}
```

Приклад відповіді:

```json
{
    "id": 1,
    "name": "Food"
}
```

### Accounts

| Метод | Маршрут | Призначення | HTTP-статус |
|---|---|---|---|
| GET | /account/:user_id | Отримання рахунку користувача | 200 |
| POST | /account/:user_id/top-up | Поповнення рахунку | 200 |

Приклад GET /account/1 після створення користувача:

```json
{
    "id": 1,
    "user_id": 1,
    "balance": 0
}
```

Приклад запиту POST /account/1/top-up:

```json
{
    "amount": 1000
}
```

Приклад відповіді після поповнення:

```json
{
    "id": 1,
    "user_id": 1,
    "balance": 1000
}
```

### Records

| Метод | Маршрут | Призначення | HTTP-статус |
|---|---|---|---|
| POST | /record | Створення витрати та списання коштів | 201 |
| GET | /record/:record_id | Отримання витрати за ID | 200 |
| GET | /record?user_id=X&category_id=Y | Фільтрація витрат | 200 |
| DELETE | /record/:record_id | Видалення витрати | 204 |

Приклад запиту POST /record після поповнення рахунку та створення категорії:

```json
{
    "user_id": 1,
    "category_id": 1,
    "amount": 250.50
}
```

Приклад відповіді:

```json
{
    "id": 1,
    "user_id": 1,
    "category_id": 1,
    "created_at": "2026-12-06T23:46:42.067Z",
    "amount": 250.5
}
```

Після створення витрати баланс користувача становитиме 749.50. Дата створення повертається у форматі ISO 8601 (UTC). У наведених прикладах ID та дата умовні; під час роботи використовуються фактичні ID, отримані від API.

### Фільтрація витрат

```http
GET /record?user_id=1
GET /record?category_id=1
GET /record?user_id=1&category_id=1
```

Якщо передано обидва параметри, записи повинні відповідати обом умовам. Якщо відповідних записів немає, повертається порожній масив зі статусом 200 OK. За відсутності обох параметрів повертається 400 Bad Request.

## Реалізація бізнес-логіки

### Створення рахунку

Під час POST /user створюються користувач та його рахунок із нульовим балансом. Обидві операції виконуються в одній транзакції Sequelize. Якщо одна операція завершується помилкою, зміни не фіксуються.

### Поповнення рахунку

Під час POST /account/:user_id/top-up перевіряються ID користувача та сума поповнення. У транзакції отримується рахунок із блокуванням рядка `FOR UPDATE` (`transaction.LOCK.UPDATE`), обчислюється новий баланс і зберігається зміна. Поповнення, яке перевищує максимально допустимий баланс, відхиляється.

### Списання коштів

Створення витрати виконується в транзакції:

1. Валідуються вхідні дані.
2. Перевіряється наявність користувача та категорії з блокуваннями `KEY SHARE`.
3. Отримується рахунок користувача з блокуванням `FOR UPDATE`.
4. Перевіряється достатність коштів.
5. Оновлюється баланс рахунку.
6. Створюється запис витрати.
7. Перетворюється та валідується DTO відповіді, після чого транзакція фіксується.

```mermaid
flowchart TD
    A[POST /record] --> B[Валідація даних]
    B --> C[Початок транзакції]
    C --> D[Перевірка користувача та категорії]
    D --> E[Блокування рахунку FOR UPDATE]
    E --> F{Коштів достатньо?}
    F -- Так --> G[Списання суми]
    G --> H[Створення витрати]
    H --> I[Формування DTO та commit]
    I --> J[201 Created]
    F -- Ні --> K[Rollback]
    K --> L[400 insufficient_funds]
```

Якщо під час транзакції виникає помилка, Sequelize виконує rollback. Це не дозволяє зберегти витрату без відповідного списання або списати кошти без створення витрати.

### Приклад зміни балансу

| Операція | Сума | Баланс |
|---|---:|---:|
| Створення рахунку | — | 0.00 |
| Поповнення | 1000.00 | 1000.00 |
| Створення витрати | 250.50 | 749.50 |
| Спроба витрати на 1000.00 | Відхилено | 749.50 |

Для недостатнього балансу повертається 400 Bad Request:

```json
{
    "error": "insufficient_funds",
    "message": "Insufficient account balance"
}
```

Видалення запису витрати через DELETE /record/:record_id не повертає списані кошти на баланс. Каскадне видалення витрат під час видалення категорії також не повертає кошти. Повернення коштів не передбачене індивідуальним завданням і в поточній реалізації не виконується.

## Валідація та DTO

Для перевірки даних використовується бібліотека Zod. Схеми вхідних даних визначено в `src/schemas/index.js`.

| Дані | Правила |
|---|---|
| ID | Ціле додатне число до 2147483647 |
| ID у URL та query | Рядок із десятковим цілим додатним ID без початкових нулів; перетворюється на число |
| name | Рядок після trim, від 1 до 100 символів, без нульового символу |
| amount | Число від 0.01 до 9999999999.99, максимум два десяткові знаки |
| balance | Число від 0 до 9999999999.99, максимум два десяткові знаки |
| Фільтрація | Щонайменше один із параметрів user_id або category_id |

DTO (Data Transfer Object) визначені в `src/dto/index.js` та використовуються для формування відповідей API. Для User, Category, Record і Account застосовуються схеми валідації вихідних даних. Грошові значення Sequelize перетворюються на числа, дата витрати — на рядок ISO 8601.

Для додаткового захисту на рівні БД застосовуються обмеження NOT NULL, UNIQUE, FOREIGN KEY та CHECK для суми витрати і балансу рахунку.

## Обробка помилок

Централізована обробка помилок реалізована у `src/middleware/errorHandler.js`. Клас `ApiError` містить HTTP-статус, код помилки, повідомлення та необов'язковий масив деталей.

Приклад запиту поповнення з нульовою сумою:

```json
{
    "amount": 0
}
```

Відповідь 400 Bad Request:

```json
{
    "error": "invalid_request",
    "message": "Invalid request",
    "details": [
        {
            "field": "amount",
            "message": "Amount must be positive"
        }
    ]
}
```

Запит GET /record без параметрів повертає:

```json
{
    "error": "invalid_request",
    "message": "At least one query parameter ('user_id' or 'category_id') is required for filtration"
}
```

Запит до неіснуючого рахунку повертає 404 Not Found:

```json
{
    "error": "not_found",
    "message": "Account not found"
}
```

### HTTP-статуси

| Статус | Призначення |
|---|---|
| 200 OK | Отримання даних або успішне поповнення рахунку |
| 201 Created | Створення ресурсу |
| 204 No Content | Видалення ресурсу |
| 400 Bad Request | Некоректні дані, відсутність фільтрів або недостатній баланс |
| 404 Not Found | Ресурс або маршрут не знайдено |
| 500 Internal Server Error | Внутрішня помилка сервера |

## Healthcheck API

**Запит:** GET /healthz/live

**HTTP-статус:** 200 OK

Приклад відповіді:

```json
{
    "status": "alive",
    "timestamp": "2026-12-06T23:46:07.714Z"
}
```

Ендпоінт перевіряє працездатність HTTP-сервера. З'єднання з PostgreSQL перевіряється перед запуском сервера, але сам Healthcheck не виконує окремий запит до БД при кожному зверненні.

## Запуск через Docker Compose

### Вимоги

- Git
- Docker та Docker Compose
- Node.js 22 та npm для локального ESLint, Bruno CLI та інтеграційного тесту

### Клонування репозиторію

```bash
git clone https://github.com/Mars-back/Backend.git
cd Backend/lab_3
```

Якщо репозиторій уже клоновано, достатньо перейти в директорію `lab_3`.

### Налаштування середовища

Для першого запуску створити `.env` з `.env.example`.

Linux/macOS/Git Bash:

```bash
cp .env.example .env
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

У файлі `.env` замінити `replace_with_local_password` на власний локальний пароль. Якщо `.env` уже існує, не потрібно створювати його повторно або змінювати пароль існуючої бази без окремого налаштування PostgreSQL.

### Збірка та запуск

```bash
docker compose up --build -d
docker compose ps
```

### Перевірка контейнерів та API

```bash
docker compose logs api
docker compose exec api npm run db:migrate:status
```

Після готовності сервера:

```bash
curl -i http://127.0.0.1:8083/healthz/live
curl -i http://127.0.0.1:8083/users
curl -i http://127.0.0.1:8083/category
```

У Windows PowerShell можна використовувати `curl.exe`.

### Перевірка бази даних

Якщо використовуються назва БД і користувач із `.env.example`:

```bash
docker compose exec db psql -U expense_user -d expense_db
```

У консолі PostgreSQL:

```sql
SELECT version();
SELECT current_database();
SELECT current_user;
SELECT * FROM users;
SELECT * FROM categories;
SELECT * FROM records;
SELECT * FROM accounts;
```

Для перегляду таблиць використовується команда `\dt`, для виходу — `\q`.

### Зупинка контейнерів

```bash
docker compose down
```

Іменований volume PostgreSQL при цьому зберігається. Після повторного запуску контейнерів дані залишаються доступними.

Команда `docker compose down -v` додатково видаляє volume разом із даними БД. Вона використовується для повного очищення тестового середовища в CI, а не для звичайної локальної зупинки.

## Тестування API у Bruno

Для третьої лабораторної підготовлено окрему колекцію у форматі Bruno OpenCollection: [bruno_collection](./bruno_collection).

### Структура колекції

```text
bruno_collection/
├── .gitignore
├── opencollection.yml
├── Healthcheck.yml
├── Users/
│   ├── folder.yml
│   ├── Create Users.yml
│   ├── Users.yml
│   ├── Get User.yml
│   └── Invalid User Name.yml
├── Categories/
│   ├── folder.yml
│   ├── Create Category.yml
│   └── Get Categories.yml
├── Accounts/
│   ├── folder.yml
│   ├── Get Account.yml
│   ├── Top Up Account.yml
│   ├── Negative Top Up.yml
│   ├── Zero Top Up.yml
│   ├── Invalid Amount Type.yml
│   └── Invalid Decimal Precision.yml
├── Records/
│   ├── folder.yml
│   ├── Create Record.yml
│   ├── Get Record.yml
│   ├── Filter by User.yml
│   ├── Filter by Category.yml
│   ├── Filter by User and Category.yml
│   ├── Filter without Parameters.yml
│   ├── Check Balance.yml
│   ├── Insufficient Funds.yml
│   └── Check Balance After Rejection.yml
└── Cleanup/
    ├── folder.yml
    ├── Delete Record.yml
    ├── Delete Category.yml
    ├── Delete User.yml
    ├── Deleted Account.yml
    ├── Deleted Record.yml
    └── Get Deleted User.yml
```

### Змінні колекції

| Змінна | Призначення |
|---|---|
| baseUrl | Базова адреса API |
| userId | ID створеного користувача |
| categoryId | ID створеної категорії |
| recordId | ID створеної витрати |

Базова адреса колекції:

```text
http://127.0.0.1:8083
```

ID отримуються з відповідей API під час створення ресурсів. Колекція виконується послідовно: створення користувача, категорії, поповнення рахунку, перевірка витрат та балансу, видалення ресурсів і перевірка Healthcheck.

Видалення витрати виконується перед видаленням категорії та користувача, оскільки каскадне видалення могло б видалити витрату раніше. Після очищення перевіряється відсутність видалених ресурсів.

### Запуск через Bruno

1. Запустити Docker Compose у директорії `lab_3`.
2. Відкрити Bruno та вибрати Open Collection.
3. Відкрити директорію `lab_3/bruno_collection`.
4. Перевірити `baseUrl` та запустити повну колекцію в послідовному режимі.

### Запуск через Bruno CLI

З кореня репозиторію після готовності API виконати:

```bash
cd lab_3/bruno_collection
npx --yes --package @usebruno/cli bru run
```

### Результати тестування

| Група | Кількість HTTP-запитів |
|---|---:|
| Users | 4 |
| Categories | 2 |
| Accounts | 6 |
| Records | 9 |
| Cleanup | 6 |
| Healthcheck | 1 |
| Усього | 28 |

Перевіряються створення та отримання ресурсів, фільтрація, початковий баланс, поповнення, списання, недостатність коштів, незмінність балансу після відхиленої операції, валідація та видалення.

Результат підтвердженого запуску Bruno CLI:

| Показник | Результат |
|---|---:|
| HTTP-запити | 28/28 |
| Автоматичні тести | 82/82 |
| Невдалі запити | 0 |
| Статус | PASS |

Статуси 400 і 404 у негативних тестах є очікуваними результатами. Кількість тестів відображає кількість виконаних перевірок у колекції, а не відсоток покриття коду.

## Інтеграційний тест конкурентних транзакцій

Для перевірки паралельних операцій використовується `tests/concurrency.test.js`, реалізований із використанням `node:test`, `node:assert/strict` та `fetch`.

Тест виконує HTTP-запити до запущеного API:

1. Створює тестового користувача та категорію.
2. Паралельно поповнює рахунок на 60 та 40 за допомогою `Promise.all`.
3. Перевіряє баланс 100.
4. Паралельно надсилає два запити на створення витрати по 80.
5. Перевіряє, що один запит повертає 201, а інший — 400 `insufficient_funds`.
6. Перевіряє кінцевий баланс 20 та наявність лише однієї витрати на 80.
7. Видаляє створені тестові ресурси за допомогою `t.after`.

Цей сценарій перевіряє, що конкурентні операції не призводять до втрати поповнення або подвійного списання за недостатнього балансу. Порядок, у якому два одночасні запити завершуються, не є фіксованим.

Для запуску з директорії `lab_3` після готовності API:

```bash
npm ci
npm run test:integration
```

За замовчуванням тест використовує http://127.0.0.1:8083. За потреби адресу можна змінити через змінну середовища `BASE_URL`.

Результат підтвердженого запуску:

| Показник | Результат |
|---|---:|
| Інтеграційні тести | 1 |
| Успішні | 1 |
| Невдалі | 0 |

## Статичний аналіз коду

Для перевірки програмного коду використовується ESLint. З директорії `lab_3`:

```bash
npm ci
npm run lint
```

## GitHub Actions

![CI](https://github.com/Mars-back/Backend/actions/workflows/lab_3-ci.yml/badge.svg)

Для третьої лабораторної створено окремий workflow. Він запускається після push у гілку main або pull request до цієї гілки при змінах у `lab_3/` або конфігурації workflow. Також доступний ручний запуск.

Етапи автоматичної перевірки:

1. Завантаження репозиторію та налаштування Node.js 22.
2. Встановлення залежностей через `npm ci`.
3. Перевірка коду ESLint.
4. Перевірка конфігурації Docker Compose.
5. Збірка та запуск API і PostgreSQL.
6. Очікування готовності API через `/healthz/live`.
7. Перегляд стану міграцій через `npm run db:migrate:status`.
8. Запуск усієї колекції Bruno CLI.
9. Запуск інтеграційного тесту конкурентних транзакцій.
10. Виведення логів контейнерів у разі помилки.
11. Зупинка контейнерів та видалення тестового volume.

Для CI використовується окрема тестова база, налаштована через змінні середовища workflow. Локальний `.env` не потрібен для виконання GitHub Actions.

[Результати автоматичних перевірок](https://github.com/Mars-back/Backend/actions/workflows/lab_3-ci.yml).

[Успішний запуск CI з Bruno та інтеграційним тестом](https://github.com/Mars-back/Backend/actions/runs/47725802141).

## Висновок

Під час виконання лабораторної роботи In-Memory сховище замінено на PostgreSQL. Реалізовано ORM-моделі, зв'язки між сутностями, автоматичне застосування міграцій та збереження даних у Docker Volume.

За індивідуальним варіантом №3 додано рахунки користувачів, поповнення балансу та автоматичне списання коштів під час створення витрат. Використано транзакції й блокування рядків для забезпечення узгодженості перевірених конкурентних операцій.

Реалізовано валідацію вхідних даних і DTO, централізовану обробку помилок та обмеження на рівні бази даних. Оновлено Bruno OpenCollection та налаштовано автоматичне тестування через GitHub Actions.
